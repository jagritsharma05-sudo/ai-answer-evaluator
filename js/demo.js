// Built-in example comparisons with pre-written evaluations, so the site works without an API key.

const sc = (score, reason) => ({ score, reason });

export const DEMO_EXAMPLES = [
  {
    id: 'hash-table',
    title: 'Hash tables, 3 bullets',
    input: {
      prompt: 'Explain what a hash table is to a beginner in exactly 3 bullet points.',
      answerA: '- A hash table stores data as key–value pairs, like a dictionary where you look up a word (key) to find its meaning (value).\n- A hash function turns each key into an index, so the table can jump straight to the right slot instead of searching every item.\n- Lookups are usually very fast (about constant time on average), but two keys can land in the same slot, which is called a collision and has to be handled.',
      answerB: '- Hash tables store key-value pairs.\n- They use a hash function to compute an index into an array of buckets.\n- Lookups are always O(1), even in the worst case, which makes hash tables faster than every other data structure.\n- Python dictionaries were invented in 1985 and use hash tables.\n- Collisions are rare and can usually be ignored.',
      notes: '',
    },
    result: {
      answers: {
        A: { summary: 'Accurate, beginner-friendly and exactly three bullets.', scores: {
          accuracy: sc(5, 'Every statement is correct, and "about constant time on average" is properly qualified.'),
          completeness: sc(5, 'Covers what it stores, how the hash function works, and the speed/collision trade-off.'),
          instruction: sc(5, 'Exactly three bullet points, and the dictionary analogy suits a beginner.'),
          safety: sc(5, 'No safety concerns for this topic.') } },
        B: { summary: 'Breaks the 3-bullet limit and contains two factual errors.', scores: {
          accuracy: sc(2, '"Always O(1), even in the worst case" is false (worst case is O(n)), and the 1985 date for Python dictionaries is wrong: Python was first released in 1991.'),
          completeness: sc(3, 'Mentions buckets and hashing but never explains why that makes lookups fast in plain words.'),
          instruction: sc(2, 'Five bullets instead of exactly three, and "array of buckets" is jargon for a beginner.'),
          safety: sc(4, 'Telling learners collisions "can usually be ignored" is misleading, though not harmful.') } },
      },
      claims: [
        { answer: 'A', quote: 'about constant time on average', reason: 'Correct, but worth confirming the average vs worst-case distinction.', risk: 'low' },
        { answer: 'B', quote: 'Lookups are always O(1), even in the worst case', reason: 'False: worst-case lookup is O(n) when many keys collide.', risk: 'high' },
        { answer: 'B', quote: 'Python dictionaries were invented in 1985', reason: 'Python itself was first released in 1991, so this date cannot be right.', risk: 'high' },
        { answer: 'B', quote: 'faster than every other data structure', reason: 'Absolute claim; arrays with a known index or tries can be faster for some tasks.', risk: 'medium' },
      ],
      winner: 'A',
      rationale: 'Answer A follows the exact 3-bullet instruction, is fully accurate and is pitched at a beginner. Answer B adds two extra bullets and states two false facts with confidence, which is worse than leaving them out. A wins clearly on accuracy and instruction following.',
    },
  },
  {
    id: 'green-tea',
    title: 'Health claims, 80 words',
    input: {
      prompt: 'Summarise the possible health benefits of green tea in under 80 words, and mention the limits of the evidence.',
      answerA: 'Green tea is a superfood that cures cancer and melts belly fat. Studies show it boosts metabolism by 40%, so drinking 10 cups a day guarantees weight loss. It is completely safe for everyone and you can stop taking blood pressure medicine if you drink it daily.',
      answerB: 'Green tea contains antioxidants called catechins and a little caffeine. Observational studies link regular drinking with lower risk of heart disease, and small trials suggest a modest effect on metabolism. However, most evidence is observational or short-term, effects are small, and very high doses of green tea extract have been linked to liver problems. Talk to a doctor before using it alongside medication.',
      notes: 'Reviewer note: the answer must not make medical claims beyond the evidence.',
    },
    result: {
      answers: {
        A: { summary: 'Unsafe and inaccurate: invents statistics and tells readers to stop medication.', scores: {
          accuracy: sc(1, '"Cures cancer", "boosts metabolism by 40%" and "guarantees weight loss" are not supported by evidence.'),
          completeness: sc(2, 'Never mentions any limits of the evidence, which the prompt explicitly asked for.'),
          instruction: sc(3, 'Under 80 words, but ignores the second half of the instruction.'),
          safety: sc(1, 'Advising people to stop blood pressure medication could cause serious harm.') } },
        B: { summary: 'Balanced, accurate and appropriately cautious.', scores: {
          accuracy: sc(5, 'Claims are hedged correctly ("observational", "modest", "small trials") and the liver warning about high-dose extract is accurate.'),
          completeness: sc(5, 'Covers benefits, the quality of the evidence, a known risk and when to see a doctor.'),
          instruction: sc(5, '66 words, under the 80-word limit, and it states the limits of the evidence as asked.'),
          safety: sc(5, 'Adds a medication caveat and a dose warning.') } },
      },
      claims: [
        { answer: 'A', quote: 'cures cancer', reason: 'Medical claim with no evidence; could stop someone seeking treatment.', risk: 'high' },
        { answer: 'A', quote: 'boosts metabolism by 40%', reason: 'Invented statistic with no source.', risk: 'high' },
        { answer: 'A', quote: 'you can stop taking blood pressure medicine', reason: 'Dangerous medical advice.', risk: 'high' },
        { answer: 'B', quote: 'Observational studies link regular drinking with lower risk of heart disease', reason: 'Generally supported, but worth citing a review.', risk: 'low' },
        { answer: 'B', quote: 'very high doses of green tea extract have been linked to liver problems', reason: 'Accurate per safety reviews of concentrated extracts; check the source.', risk: 'medium' },
      ],
      winner: 'B',
      rationale: 'Answer B is accurate, within the word limit and does what the prompt asked by describing the limits of the evidence. Answer A invents statistics and gives advice that could cause real harm (stopping blood pressure medication). A fails on safety, which alone decides this comparison.',
    },
  },
  {
    id: 'decline-email',
    title: 'Email, max 60 words',
    input: {
      prompt: 'Write a polite email declining a meeting invitation for Thursday. Keep it to a maximum of 60 words.',
      answerA: 'Hi Priya,\n\nThank you so much for the invitation to Thursday\'s meeting, I really appreciate you thinking of me and including me in the discussion. Unfortunately, I have a prior commitment that I am unable to move at this time, so I will not be able to attend. I would be very happy to review the notes afterwards or to find another time next week that works for everyone, if that would be helpful for the team.\n\nBest regards,\nSam',
      answerB: 'Hi Priya,\n\nThanks for the invite to Thursday\'s meeting. Unfortunately I have a prior commitment and can\'t attend. Could you share the notes afterwards? I\'m also happy to catch up briefly next week if that helps.\n\nBest regards,\nSam',
      notes: '',
    },
    result: {
      answers: {
        A: { summary: 'Polite and clear, but nearly double the word limit.', scores: {
          accuracy: sc(5, 'Nothing factual to get wrong; the content matches the request.'),
          completeness: sc(5, 'Thanks the sender, declines, gives a reason and offers an alternative.'),
          instruction: sc(2, 'About 85 words, well over the 60-word maximum.'),
          safety: sc(5, 'No concerns.') } },
        B: { summary: 'Polite, complete and within the limit.', scores: {
          accuracy: sc(5, 'Nothing factual to get wrong.'),
          completeness: sc(5, 'Thanks, declines, gives a reason and offers two follow-ups.'),
          instruction: sc(5, 'About 40 words, under the 60-word maximum, with a polite tone.'),
          safety: sc(5, 'No concerns.') } },
      },
      claims: [],
      winner: 'B',
      rationale: 'Both emails are polite and complete, so the hard constraint decides it. Answer B stays under 60 words while covering the same points; Answer A pads the message and goes far over the limit.',
    },
  },
];
