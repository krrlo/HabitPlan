// 날짜별 이슈 파일을 검사하고 index.json(날짜 목록)과 terms.json(용어장)을 다시 만든다.
// 실행: node issue/scripts/build.mjs   (잘못된 곳이 있으면 목록을 보여주고 아무것도 쓰지 않는다)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../data/', import.meta.url);
const errors = [], terms = new Map();
const files = readdirSync(dir).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().reverse();
const str = v => typeof v === 'string' && v.trim();
for (const f of files) {
  const date = f.slice(0, 10), bad = m => errors.push(`${f}: ${m}`);
  let d; try { d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch (e) { bad(e.message); continue; }
  if (d.date !== date) bad('date가 파일 이름과 달라요');
  for (const x of d.figures ?? []) if (!str(x.name) || !str(x.value) || !/^[▲▼-]/.test(x.change ?? '')) bad(`figures 형식: ${JSON.stringify(x)}`);
  if (!d.issues?.length) { bad('issues가 비었어요'); continue; }
  const ids = new Set();
  for (const it of d.issues) {
    const at = m => bad(`[${it.id}] ${m}`);
    if (!/^[a-z0-9-]+$/.test(it.id ?? '') || ids.has(it.id)) at('id는 겹치지 않는 영문 소문자·숫자·-');
    ids.add(it.id);
    if (!['IT', '경제'].includes(it.category)) at('category는 IT 또는 경제');
    for (const k of ['title', 'summary']) if (!str(it[k])) at(`${k} 없음`);
    for (const k of ['what', 'why']) if (!Array.isArray(it[k]) || !it[k].length || !it[k].every(str)) at(`${k}는 문단 배열`);
    const text = [...(it.what ?? []), ...(it.why ?? []), it.watch ?? ''].join('\n');
    if (!Array.isArray(it.terms)) at('terms 배열 없음');
    else for (const t of it.terms) {
      if (!str(t.name) || !str(t.desc)) at('용어 이름이나 뜻이 비었어요');
      else {
        if (!text.includes(t.name)) at(`용어 "${t.name}"이 본문에 없어요`);
        if (!terms.has(t.name)) terms.set(t.name, { ...t, date, issue: it.id });
      }
    }
    if (!it.sources?.length) at('출처 없음');
    for (const s of it.sources ?? []) {
      if (!/^https:\/\//.test(s.url ?? '') || !str(s.name) || !str(s.title) || !/^\d{4}-\d\d-\d\d$/.test(s.date ?? '')) at(`출처 형식: ${s.url}`);
      else if (s.date > date) at(`출처 날짜가 발행일보다 뒤예요: ${s.url}`);
    }
  }
}
if (!files.length) errors.push('날짜 파일이 없어요');
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const save = (n, v) => writeFileSync(new URL(n, dir), JSON.stringify(v, null, 1) + '\n');
save('index.json', { days: files.map(f => f.slice(0, 10)) });
save('terms.json', [...terms.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')));
console.log(`${files.length}일, 용어 ${terms.size}개`);
