import type { RelatorioCompleto } from './tipos'

function escCsv(v: unknown): string {
  const s = String(v ?? '')
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function relatorioParaCsv(r: RelatorioCompleto): string {
  const lines: string[] = []
  lines.push('secao,chave,valor')
  lines.push(`filtro,inicio,${escCsv(r.filtro.inicio)}`)
  lines.push(`filtro,fim,${escCsv(r.filtro.fim)}`)
  lines.push(`filtro,preset,${escCsv(r.filtro.preset)}`)
  lines.push(`filtro,office_id,${escCsv(r.filtro.officeId || '')}`)

  for (const [k, v] of Object.entries(r.usoGeral)) {
    lines.push(`uso_geral,${escCsv(k)},${escCsv(v)}`)
  }

  for (const item of r.usoPorRecurso.totais) {
    lines.push(
      `uso_recurso,${escCsv(item.recurso + '/' + item.acao)},${escCsv(item.total)}`,
    )
  }
  for (const n of r.usoPorRecurso.nuncaUsados) {
    lines.push(`nunca_usado,${escCsv(n)},0`)
  }

  for (const e of r.porEscritorio) {
    lines.push(
      `escritorio,${escCsv(e.nome)},usos=${e.usos};ultimo=${e.ultimoAcesso || ''};cota=${e.cotaUsada};desligadas=${e.funcoesDesligadas.join('|')}`,
    )
  }

  for (const c of r.custoIa) {
    lines.push(
      `custo_ia,${escCsv(c.nome)},custo=${c.custoBrl};chamadas=${c.chamadas};margem=${c.margemBrl};plano=${c.plano || ''}`,
    )
  }

  for (const risco of r.retencaoRisco) {
    lines.push(
      `risco,${escCsv(risco.nome)},dias_sem_uso=${risco.diasSemUso};ultimo=${risco.ultimoAcesso || ''}`,
    )
  }

  return lines.join('\n')
}

/** HTML mínimo para impressão / "Salvar como PDF" no browser. */
export function relatorioParaHtml(r: RelatorioCompleto): string {
  const g = r.usoGeral
  const rowsEsc = r.porEscritorio
    .slice(0, 50)
    .map(
      (e) =>
        `<tr><td>${escHtml(e.nome)}</td><td>${e.usos}</td><td>${escHtml(e.ultimoAcesso || '—')}</td><td>${e.cotaUsada}</td><td>${escHtml(e.funcoesDesligadas.join(', ') || '—')}</td></tr>`,
    )
    .join('')
  const rowsCusto = r.custoIa
    .slice(0, 50)
    .map(
      (c) =>
        `<tr><td>${escHtml(c.nome)}</td><td>${c.custoBrl.toFixed(2)}</td><td>${c.chamadas}</td><td>${c.margemBrl.toFixed(2)}</td><td>${escHtml(c.plano || '')}</td></tr>`,
    )
    .join('')
  const rowsRisco = r.retencaoRisco
    .slice(0, 50)
    .map(
      (x) =>
        `<tr><td>${escHtml(x.nome)}</td><td>${x.diasSemUso}</td><td>${escHtml(x.ultimoAcesso || '—')}</td></tr>`,
    )
    .join('')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><title>Relatórios Marple</title>
<style>
body{font-family:system-ui,sans-serif;padding:24px;color:#111}
h1{font-size:20px}h2{font-size:16px;margin-top:28px}
table{border-collapse:collapse;width:100%;font-size:12px}
th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}
th{background:#f5f5f5}
.meta{color:#666;font-size:12px;margin-bottom:16px}
</style></head><body>
<h1>Relatórios Marple</h1>
<p class="meta">Período: ${escHtml(r.filtro.inicio)} → ${escHtml(r.filtro.fim)}${r.filtro.officeId ? ` · Office ${escHtml(r.filtro.officeId)}` : ''}</p>
<h2>Uso geral</h2>
<ul>
<li>Escritórios ativos: ${g.escritoriosAtivos}</li>
<li>Usuários ativos (d/s/m): ${g.usuariosAtivosDiario} / ${g.usuariosAtivosSemanal} / ${g.usuariosAtivosMensal}</li>
<li>Petições: ${g.peticoes} · Mensagens: ${g.mensagens} · Contratos: ${g.contratos} · Análises: ${g.analises}</li>
<li>Documentos gerados: ${g.documentosGerados}</li>
</ul>
<h2>Por escritório</h2>
<table><thead><tr><th>Escritório</th><th>Usos</th><th>Último acesso</th><th>Cota</th><th>Funções off</th></tr></thead><tbody>${rowsEsc}</tbody></table>
<h2>Custo IA</h2>
<table><thead><tr><th>Escritório</th><th>Custo R$</th><th>Chamadas</th><th>Margem</th><th>Plano</th></tr></thead><tbody>${rowsCusto}</tbody></table>
<h2>Retenção / risco (7+ dias)</h2>
<table><thead><tr><th>Escritório</th><th>Dias sem uso</th><th>Último acesso</th></tr></thead><tbody>${rowsRisco}</tbody></table>
</body></html>`
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
