// Pattern-based minimization only, NOT anonymization; names/context can still identify people.
export const PRIVACY_VERSION='staging-v1';
export function minimizePrompt(text){
 let count=0;
 const patterns=[
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi,
  /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,
  /\b\d{11}\b/g,
  /(?:\+|\b00)\d{1,3}(?:[ ./()-]{0,3}\d){7,12}\b/g, // +49 176 1234567, 0049 ...
  /\b0\d{2,4} ?[/ -] ?\d(?:[ -]?\d){4,8}\b/g, // 0176 12345678, 089/123456
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{4,5}[\s.-]\d{4}\b/g
 ];
 let minimized=text;
 for(const pattern of patterns)minimized=minimized.replace(pattern,()=>{count++;return '[DADO OMITIDO]';});
 return {prompt:minimized,count};
}
// This candidate is deliberately incapable of sending school data to an external provider.
export function mockGenerate({operation}){
 if(operation==='school_correction')return JSON.stringify({niveau_einschaetzung:'SIMULAÇÃO',status:'noch nicht erreicht',erfuellung:'Simulação técnica; não é avaliação.',aufbau:'Sem avaliação real.',sprache:'Sem avaliação real.',tipp:'Usar apenas dados fictícios em homologação.',korrekturen:[]});
 throw Error('Practice and assignment generation require a validated provider and fixtures.');
}
