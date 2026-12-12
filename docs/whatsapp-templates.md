# Templates WhatsApp (Meta Cloud API) — Marple

Textos para aprovação no **WhatsApp Manager** (Meta Business). Idioma: `pt_BR`. Categoria sugerida: **UTILITY**.

Nomes técnicos usados pelo app (`lib/whatsapp/tipos.ts`):

| ID interno | Nome do template na Meta |
|---|---|
| `documentos_pendentes` | `marple_documentos_pendentes` |
| `lembrete_prazo` | `marple_lembrete_prazo` |
| `andamento_caso` | `marple_andamento_caso` |
| `link_portal` | `marple_link_portal` |

---

## 1) `marple_documentos_pendentes`

**Corpo:**

```
Olá, {{1}}. Para andarmos no seu caso, ainda precisamos dos seguintes documentos: {{2}}. Acesse o portal: {{3}}. — {{4}}
```

| Variável | Conteúdo |
|---|---|
| `{{1}}` | Nome do cliente |
| `{{2}}` | Lista curta de documentos pendentes |
| `{{3}}` | Link do portal |
| `{{4}}` | Nome do escritório |

**Botão (opcional):** URL dinâmica → portal (`{{3}}`)  
**Rodapé sugerido:** “Responda PARAR para não receber mais mensagens.”

---

## 2) `marple_lembrete_prazo`

**Corpo:**

```
Olá, {{1}}. Lembrete: {{2}} em {{3}}. Em caso de dúvida, fale com {{4}}.
```

| Variável | Conteúdo |
|---|---|
| `{{1}}` | Nome do cliente |
| `{{2}}` | Descrição do compromisso/prazo |
| `{{3}}` | Data (ex.: 15/03/2026) |
| `{{4}}` | Nome do escritório |

---

## 3) `marple_andamento_caso`

**Corpo:**

```
Olá, {{1}}. Atualização do seu caso: {{2}}. Equipe {{3}}.
```

| Variável | Conteúdo |
|---|---|
| `{{1}}` | Nome do cliente |
| `{{2}}` | Resumo curto do andamento |
| `{{3}}` | Nome do escritório |

---

## 4) `marple_link_portal`

**Corpo:**

```
Olá, {{1}}. Acesse seu portal seguro para documentos e andamentos: {{2}}. — {{3}}
```

| Variável | Conteúdo |
|---|---|
| `{{1}}` | Nome do cliente |
| `{{2}}` | URL do portal |
| `{{3}}` | Nome do escritório |

---

## Opt-out

- Link público: `/whatsapp/parar?t=TOKEN`
- Resposta do cliente com `PARAR`, `STOP`, `SAIR` etc. → opt-out automático via webhook.

Veja também: [whatsapp-setup.md](./whatsapp-setup.md).
