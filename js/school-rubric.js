// Original formative guidance, not an official DSD or CEFR scoring rubric.
export const RUBRIC_VERSION='sprach-v1';
export const SCALE=['Ainda não demonstrado','Em desenvolvimento','Adequado','Consistente'];
export const CRITERIA={task:'Cumprimento da tarefa',structure:'Organização e coesão',accuracy:'Correção linguística',range:'Repertório e adequação'};
export const LEVEL_HINTS={
 A2:{task:'Responde aos pontos principais com informações simples.',structure:'Organiza frases em sequência compreensível; usa conectores básicos.',accuracy:'Usa estruturas frequentes de maneira que a mensagem seja compreensível.',range:'Emprega vocabulário de situações familiares e expressões simples.'},
 B1:{task:'Desenvolve o tema, responde aos pontos e sustenta ideias com exemplos.',structure:'Constrói texto conectado, com parágrafos e progressão clara.',accuracy:'Controla estruturas comuns; erros não prejudicam a compreensão global.',range:'Usa vocabulário suficiente, conectores e variação adequada ao gênero.'},
 C1:{task:'Desenvolve argumentos com profundidade, precisão e consideração do leitor.',structure:'Integra ideias complexas, com coesão, transições e organização deliberada.',accuracy:'Mantém controle consistente de estruturas complexas e precisão lexical.',range:'Adapta registro, vocabulário e estilo com flexibilidade e nuance.'}
};
export function formatRubric(r){
 if(!r||r.version!==RUBRIC_VERSION||!LEVEL_HINTS[r.level])return [];
 const lines=[];
 for(const [key,label] of Object.entries(CRITERIA)){const score=r.scores?.[key];if(Number.isInteger(score)&&score>=0&&score<=3)lines.push([label,SCALE[score]]);}
 for(const c of (Array.isArray(r.custom)?r.custom.slice(0,2):[])){if(typeof c?.label==='string'&&Number.isInteger(c.score)&&c.score>=0&&c.score<=3)lines.push([c.label,SCALE[c.score]+(c.note?' · '+c.note:'')]);}
 return lines;
}
