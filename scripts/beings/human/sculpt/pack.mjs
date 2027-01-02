// scripts/beings/human/sculpt/pack.mjs — Table de tableaux de nombres dans un .json léger : chaque tableau en entiers de 16 bits (base64), avec
// son pas. packTable(objet) -> texte ; readTable(texte) -> le même objet, tableaux en Float64Array.
export const packTable = (o) => JSON.stringify(o, (k, v) => {
  if (!Array.isArray(v) || v.length < 24 || v.some((x) => typeof x !== 'number')) return v;
  const whole = v.every((x) => Number.isInteger(x)), m = Math.max(...v.map(Math.abs)), s = whole && m < 32768 ? 1 : (m || 1) / 32767; return { s, b: Buffer.from(Int16Array.from(v, (x) => Math.round(x / s)).buffer).toString('base64') };
});
export const readTable = (t) => JSON.parse(t, (k, v) => (v && typeof v === 'object' && typeof v.b === 'string' && v.s ? (() => { const b = Buffer.from(v.b, 'base64'), a = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return Float64Array.from(a, (x) => x * v.s); })() : v));
