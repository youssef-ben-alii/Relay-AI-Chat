// shortcut: ne repère que les formes connues, ajouter un motif quand un secret passe au travers.
// Même contenu dans extension/secrets.js et panneau/hooks/secrets.ts : modifier les deux ensemble.
const SECRET_WORDS = 'password|passwd|passphrase|passcode|pwd|mots? de passe|mdp|contraseñas?|api[_ -]?key|clé (?:api|secrète|privée)|clave (?:api|secreta|privada)|secret|(?:secret|private|access)[_ -]?key|token';
// Dans du code, « password: string » ou « token = getToken() » ne sont pas des secrets.
const NOT_SECRET = String.raw`(?!(?:string|number|boolean|undefined|required|optional)\b|[\w.$]+\([^\s]*\)|process\.env|import\.meta|os\.environ)`;
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)[-_][\w-]{16,}/g,
  /\b(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-|hf_|npm_|whsec_)[\w-]{16,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[\w-]{35}/g,
  /\b\d{8,10}:[\w-]{35}(?![\w-])/g, // robot Telegram
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*/g,
  /(?<=\bBearer\s+)[\w.~+/-]{16,}=*/gi,
  /(?<=\bAuthorization["']?\s*:\s*["']?Basic\s+)[\w+/]{8,}=*/gi,
  /(?<=:\/\/[^\s:/@]+:)[^\s@/]+(?=@)/g,
  /(?<=\bmysql(?:dump|admin)?\b[^\n]{0,120}\s-p)[^\s-][^\s]{3,}/g,
  // « mdp: … », « SECRET_KEY = … »
  new RegExp(String.raw`(?<=(?:${SECRET_WORDS})["'*` + '`' + String.raw`]*\s*[:=]\s*["'*` + '`' + String.raw`]*)${NOT_SECRET}[^\s"'` + '`' + String.raw`,;*|]{6,}`, 'gi'),
  // « mon mot de passe est … », « | password | … | » : seulement si la valeur contient un chiffre, sinon « est obligatoire » serait masqué.
  new RegExp(String.raw`(?<=(?:${SECRET_WORDS}|\bclave)["'*` + '`' + String.raw`]*\s*(?:est|c['’]est|is|es|:|=|\|)?\s*["'*` + '`' + String.raw`]*)${NOT_SECRET}(?=[^\s"'` + '`' + String.raw`,;*|]*\d)[^\s"'` + '`' + String.raw`,;*|]{6,}`, 'gi'),
  /(?<=(?:\b|_)pass\s*=\s*["']?)[^\s"'`,;]{4,}/gi,
  /(?<=\bpin["'*]*\s*(?:code\s*)?(?:est|is|es|:|=)\s*["'*]*)\d{4,8}\b/gi,
];

// Cartes et IBAN : la clé de contrôle évite de masquer un nombre quelconque.
const isCard = (s: string) => [...s.replace(/\D/g, '')].reverse().reduce((sum, d, i) => sum + (i % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][+d]! : +d), 0) % 10 === 0;
const isIban = (s: string) => {
  const c = s.replace(/ /g, '');
  return c.length > 14 && [...c.slice(4) + c.slice(0, 4)].reduce((r, x) => +(r + String(parseInt(x, 36))) % 97, 0) === 1;
};

export function maskSecrets(text: string) {
  let count = 0;
  const hide = (m: string) => {
    if (m.includes('SECRET_MASQUÉ')) return m;
    count++;
    return '[SECRET_MASQUÉ]';
  };
  for (const p of SECRET_PATTERNS) text = text.replace(p, hide);
  text = text.replace(/\b[2-6]\d{3}(?:[ -]?\d{4}){3}\b/g, m => (isCard(m) ? hide(m) : m));
  text = text.replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g, m => (isIban(m) ? hide(m) : m));
  return { text, count };
}
