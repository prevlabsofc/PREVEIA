# Checklist pós-deploy (SEO / GEO / AEO)

1. **Search Console**  
   Propriedade por **domínio** (`marple.com.br`) via DNS no Cloudflare (registro TXT). Não usar só prefixo www.

2. **Sitemap**  
   Enviar `https://marple.com.br/sitemap.xml` no GSC.

3. **Bing Webmaster**  
   Importar o site a partir do Google Search Console.

4. **Rich Results Test**  
   Testar home, `/perguntas-frequentes` e uma página-alvo (FAQPage, Organization, SoftwareApplication, BreadcrumbList).

5. **Arquivos**  
   Abrir `https://marple.com.br/robots.txt` e `https://marple.com.br/llms.txt`. Confirmar `https://marple.com.br/llms-full.txt`.

6. **Cloudflare**  
   Não bloquear bots de busca e de IA (Googlebot, Bingbot, GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Applebot-Extended). Bot Fight Mode / WAF: permitir esses UAs nas páginas públicas.  
   **AI Crawl Control / Managed robots.txt:** hoje o CF injeta `Disallow: /` para ClaudeBot, GPTBot, Google-Extended, Applebot-Extended etc. *antes* do `robots.ts` do app. O app tem **uma** regra (`User-agent: *` com Allow `/`). Se o Managed Content continuar bloqueando esses UAs, eles ficam bloqueados na prática — liberar/desligar o bloqueio no painel para a lista acima.

7. **Indexação manual no GSC**  
   Pedir indexação de: `/`, `/sobre`, `/perguntas-frequentes`, `/ia-para-advogados`, `/ia-para-advogado-previdenciario`, `/gerador-de-peticoes-com-ia`, `/gerador-de-peticoes-previdenciarias-com-ia`, `/software-juridico-para-advogados`, `/software-para-advogado-previdenciario`.  
   **Não** pedir as páginas de contrato enquanto `SEO_PAGINA_CONTRATOS_PUBLICADA` for `false`.

8. **Verificação**  
   Preencher `NEXT_PUBLIC_GSC_VERIFICATION` e `NEXT_PUBLIC_BING_VERIFICATION` se não usar só DNS.

9. **Previews**  
   Deploys com `VERCEL_ENV` diferente de `production` saem com `noindex`.
