import { isTopic, type Topic } from './quoteTopics';

// Hand-tagged topics for the closed quotes (1-3 each). A quote is listed only when it really speaks to
// the topic; every id not listed is a generic quote and stays eligible for any text. Ids are stable.
// Format: "id: topic topic". Abbreviations: see ABBREVIATIONS below.
const ABBREVIATIONS: Record<string, Topic> = {
  wk: 'work', sc: 'school', mo: 'money', fa: 'family', ro: 'romance', fr: 'friends', fu: 'future',
  re: 'rest', co: 'comparison', wa: 'waiting', fi: 'fairness', ch: 'change', bd: 'bigday', sw: 'selfworth',
};

const TABLE = `
calm-03: re
calm-09: wk
calm-13: wk
calm-14: co fu
calm-15: re
calm-18: re wk
calm-24: re
calm-26: bd re
calm-27: bd
calm-29: fu
calm-30: fa fr
calm-31: re
calm-34: re
calm-38: wa fu
calm-40: re
calm-41: fu
anxious-01: bd
anxious-06: bd
anxious-08: bd
anxious-09: bd
anxious-11: bd
anxious-12: sw
anxious-14: fu bd
anxious-15: wa fu
anxious-21: re
anxious-23: re
anxious-24: bd
anxious-25: bd fr
anxious-27: co re
anxious-29: bd
anxious-30: re
anxious-31: bd
anxious-34: bd sw
anxious-35: fu bd
anxious-37: bd
anxious-39: fu
anxious-40: bd sc wk
anxious-41: wk bd
anxious-42: fu bd
unmotivated-01: re
unmotivated-03: re
unmotivated-04: co re
unmotivated-05: re
unmotivated-06: wk sc
unmotivated-08: wk
unmotivated-10: fu
unmotivated-12: fu wa
unmotivated-13: re
unmotivated-14: fu
unmotivated-15: wa ch
unmotivated-16: wk re
unmotivated-17: re
unmotivated-18: re
unmotivated-19: wk re
unmotivated-20: re wk
unmotivated-21: re
unmotivated-25: wk
unmotivated-27: fr sc
unmotivated-28: wk sc
unmotivated-30: sc
unmotivated-32: ch fu
unmotivated-33: re
unmotivated-34: fu ch
unmotivated-35: fu
unmotivated-36: co
unmotivated-37: fu
unmotivated-39: wk
unmotivated-40: wk
unmotivated-41: wk bd
grateful-02: fa
grateful-06: fa fr
grateful-07: fr
grateful-13: fu
grateful-14: wa
grateful-15: fa sc mo
grateful-18: fa
grateful-24: fr
grateful-25: fr
grateful-28: fa
grateful-29: fu
grateful-33: fu
grateful-35: wk mo
grateful-36: fr
grateful-37: fr wk
grateful-38: fu
grateful-40: wk fr
grateful-41: fu
heartbroken-01: ro
heartbroken-03: ro
heartbroken-04: re
heartbroken-05: ro
heartbroken-06: ro fr
heartbroken-07: re
heartbroken-08: ro co
heartbroken-10: ro
heartbroken-12: ro fu
heartbroken-13: ro
heartbroken-14: ro sw
heartbroken-15: ro
heartbroken-16: ro
heartbroken-17: ro fi
heartbroken-21: ro wa
heartbroken-22: wa
heartbroken-24: ro
heartbroken-25: ro fr
heartbroken-26: ro
heartbroken-28: ro fu
heartbroken-29: re
heartbroken-30: fu
heartbroken-31: ch
heartbroken-32: ro
heartbroken-33: ro sw
heartbroken-34: ro fu
heartbroken-35: ro
heartbroken-36: ro ch
heartbroken-37: ro
heartbroken-38: ro
heartbroken-39: ro
heartbroken-40: re
heartbroken-41: ro fi
hopeful-06: fu
hopeful-07: wk fu bd
hopeful-08: fu
hopeful-09: fu
hopeful-10: fu fr
hopeful-11: fu wa
hopeful-12: ch wa
hopeful-13: bd fu
hopeful-14: fu
hopeful-15: fu
hopeful-19: wa
hopeful-24: fu fr
hopeful-25: fu mo
hopeful-26: fu
hopeful-27: mo fu
hopeful-28: wk fu
hopeful-29: fu
hopeful-30: bd fu
hopeful-32: fu
hopeful-33: fu
hopeful-34: fu
hopeful-35: wa
hopeful-36: wa
hopeful-37: fu re
hopeful-38: ch fu
hopeful-40: bd
hopeful-41: fu
angry-01: fi
angry-03: fi
angry-06: fi
angry-08: fi
angry-09: fi
angry-10: wk
angry-12: fi
angry-13: fi re
angry-14: fi
angry-18: fi
angry-20: fi wk
angry-22: fi sw
angry-24: fa fi
angry-25: fi
angry-27: fi
angry-28: fr fi
angry-29: fi mo
angry-30: fr fi
angry-31: fi
angry-33: fi
angry-34: fa fi
angry-35: fi
angry-36: fi
angry-37: fi
angry-38: fi
angry-39: fi
angry-40: fi
angry-41: wk fi
lonely-01: fr
lonely-04: fr
lonely-05: fa fr
lonely-06: fr
lonely-07: fr
lonely-08: fa fr
lonely-09: fr
lonely-10: fr
lonely-13: fr
lonely-15: fr
lonely-16: fr
lonely-17: fa
lonely-21: fr
lonely-22: fr
lonely-24: fr wa
lonely-25: fr sc wk
lonely-26: fr
lonely-27: fr
lonely-28: fr
lonely-29: fr wk
lonely-30: fr
lonely-31: fr
lonely-32: ch fr
lonely-33: fr
lonely-34: fr
lonely-36: fr
lonely-37: fr
lonely-38: fr
lonely-39: fr
lonely-40: fr
lonely-41: fr
proud-07: wk sc
proud-08: fu
proud-09: fr sc
proud-13: co
proud-14: co
proud-21: re wk
proud-22: bd
proud-23: wk
proud-25: mo
proud-26: sc
proud-27: fa
proud-28: fu
proud-29: sc wk
proud-30: wk
proud-31: fu
proud-32: fr
proud-33: wk
proud-35: wk
proud-36: co
proud-39: sw
proud-41: fr
overwhelmed-04: re wk
overwhelmed-06: wk
overwhelmed-07: wk
overwhelmed-08: wk sc
overwhelmed-09: re wk
overwhelmed-10: wk
overwhelmed-11: wk
overwhelmed-13: wk sc
overwhelmed-14: wa
overwhelmed-15: ch
overwhelmed-16: re
overwhelmed-17: re
overwhelmed-18: re
overwhelmed-19: re
overwhelmed-20: re wk
overwhelmed-22: re
overwhelmed-24: wk sc bd
overwhelmed-26: wk fr
overwhelmed-27: wk re
overwhelmed-28: wk
overwhelmed-29: re
overwhelmed-30: fa wk
overwhelmed-31: wk sc
overwhelmed-33: wk
overwhelmed-34: fu wk
overwhelmed-35: wk
overwhelmed-37: re wk
overwhelmed-38: re
overwhelmed-39: fa wk
overwhelmed-40: bd
calm-42: mo fu
calm-43: sw
calm-44: sw
anxious-43: mo
anxious-44: mo
anxious-45: mo
anxious-46: sw
anxious-47: sw
unmotivated-42: mo
unmotivated-43: mo
unmotivated-44: mo
unmotivated-45: sw
unmotivated-46: sw co
grateful-42: mo fa
heartbroken-42: ro mo
heartbroken-43: ro mo
heartbroken-44: ro mo
heartbroken-45: ro sw
heartbroken-46: ro sw
hopeful-42: mo fu
angry-42: mo fi
angry-43: fi sw
lonely-42: mo fr
lonely-43: mo fr
lonely-44: mo fr
lonely-45: sw fr
lonely-46: sw fr
proud-42: mo fa
proud-43: sw
overwhelmed-41: mo
overwhelmed-42: mo
overwhelmed-43: mo
overwhelmed-44: sw
overwhelmed-45: sw
`;

export const QUOTE_TOPICS: Readonly<Record<string, readonly Topic[]>> = (() => {
  const out: Record<string, Topic[]> = {};
  for (const line of TABLE.split('\n')) {
    const [id, rest] = line.split(':');
    if (!rest) continue;
    const topics = rest.trim().split(/\s+/).map((code) => ABBREVIATIONS[code]).filter(isTopic);
    if (topics.length) out[id.trim()] = topics;
  }
  return out;
})();
