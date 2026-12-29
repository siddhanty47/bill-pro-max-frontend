/**
 * @file plainAnswer
 * @description Reads a typed or spoken reply to a question as a plain yes or no. Only a message
 * made of nothing but such words counts; anything else ("yes but skip 0291") is null and goes to
 * the assistant, which asks again.
 */

const YES =
  /\b(yes|yeah|yep|yup|y|ok|okay|sure|confirm|confirmed|go ahead|do it|proceed|save( it)?|haan|han|haa|ji|theek hai|thik hai|kar do|kardo)\b|हाँ|हां|जी|ठीक है|कर दो/g;
const NO =
  /\b(no|nope|nah|n|cancel( it)?|don'?t( do it)?|do not|stop|nahi|nahin|mat karo|rehne do)\b|नहीं|मत करो|रहने दो/g;
const FILLER = /\b(please|pls|thanks|thank you)\b|[\s.,!।]+/g;

export function plainAnswer(text: string): 'yes' | 'no' | null {
  const said = text.trim().toLowerCase().replace(/’/g, "'");
  if (!said || said.length > 40) return null;
  const rest = (words: RegExp) => said.replace(words, '').replace(FILLER, '');
  if (rest(NO) === '') return said.replace(FILLER, '') ? 'no' : null;
  return rest(YES) === '' ? 'yes' : null;
}
