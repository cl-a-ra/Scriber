import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ContractError, parseManifestationRequest, parseOpenQuoteRequest, parseQuoteRequest } from '../lib/aiContracts';
import { CRISIS_MESSAGE, detectCrisis } from '../lib/safety';
import { getCurrentSixHourTheme, DAILY_AFFIRMATIONS_BANK } from '../lib/cycleThemes';
import { createAIService, type AIService } from './geminiService';
import { ApiError } from './apiError';

export interface ApiRouterOptions {
  ai?: AIService;
  generationLimit?: number;
}

export function createApiRouter({ ai = createAIService(), generationLimit = 10 }: ApiRouterOptions = {}) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 10 * 60 * 1000, limit: generationLimit,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many generation requests. Please wait before trying again.', code: 'RATE_LIMITED' },
    skipSuccessfulRequests: false,
  });
  const openQuoteLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, limit: generationLimit,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes before asking for another quote.', code: 'RATE_LIMITED' },
  });
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'scriber-api', aiConfigured: ai.isConfigured() });
  });
  router.post(['/generate-quote', '/generate-manifestation'], limiter, async (req, res, next) => {
    try {
      if (!req.is('application/json')) throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send requests as application/json.');
      if (req.path === '/generate-quote') {
        const quoteRequest = parseQuoteRequest(req.body);
        // Self-harm words in the first box get a caring message and never reach the model.
        if (detectCrisis(quoteRequest.userInput)) throw new ApiError(422, 'CRISIS_CARE', CRISIS_MESSAGE);
        res.json(await ai.generateQuote(quoteRequest));
        return;
      }
      const manifestationRequest = parseManifestationRequest(req.body);
      // Self-harm words in any free-text field get the caring message and never reach the model.
      if ([manifestationRequest.intention, manifestationRequest.feeling, manifestationRequest.action].some(detectCrisis)) throw new ApiError(422, 'CRISIS_CARE', CRISIS_MESSAGE);
      res.json(await ai.generateManifestation(manifestationRequest));
    } catch (error) {
      next(error instanceof ContractError ? new ApiError(400, 'INVALID_REQUEST', error.message) : error);
    }
  });
  router.post('/open-quote', openQuoteLimiter, async (req, res, next) => {
    try {
      if (!req.is('application/json')) throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send requests as application/json.');
      const parsed = parseOpenQuoteRequest(req.body);
      // Self-harm words get a caring message and are never sent to the model.
      res.json(detectCrisis(parsed.text) ? { text: CRISIS_MESSAGE } : await ai.generateOpenQuote(parsed));
    } catch (error) {
      next(error instanceof ContractError ? new ApiError(400, 'INVALID_REQUEST', error.message) : error);
    }
  });
  router.get('/trending-themes', (_req, res) => res.json(getCurrentSixHourTheme()));
  router.get('/affirmation-of-the-day', (_req, res) => {
    const day = new Date().getDate();
    res.json(DAILY_AFFIRMATIONS_BANK[day % DAILY_AFFIRMATIONS_BANK.length]);
  });
  return router;
}
