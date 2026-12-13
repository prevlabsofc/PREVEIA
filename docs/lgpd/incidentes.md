# Procedimento de resposta a incidente — minuta

**Minuta — validar com advogado antes de cobrar clientes. Prazos abaixo são rascunho, não compromisso publicado.**

## Quem avisa

| Papel | Responsabilidade |
|-------|------------------|
| Quem descobriu | Avisa imediatamente o encarregado (privacidade@marple.com.br) e o Kauã (ops). |
| Encarregado / DPO | Avalia gravidade, decide comunicação a controladores (escritórios) e, se couber, ANPD e titulares. |
| Ops (Kauã) | Contém o incidente, preserva evidências, registra em `incidentes-registro.md`. |

## Prazos (TODO-VALIDAR com advogado)

- Contenção inicial: o mais rápido possível após ciência.
- Aviso ao controlador afetado: sem demora injustificada (minuta: até 24–72h úteis após confirmação).
- ANPD / titulares: somente se a avaliação jurídica concluir risco relevante — **não inventar prazo legal aqui**.

## Passos

1. Isolar (revogar chaves, rotacionar, bloquear acesso).
2. Registrar: data, sistemas, dados envolvidos (categorias, não copiar CPF/laudos no registro público).
3. Avaliar: dados de saúde? volume? criptografia em repouso/trânsito?
4. Comunicar controladores com fatos verificados.
5. Pós-incidente: correção, revisão de acesso, lição aprendida.

Registro operacional (sem banco novo): `docs/lgpd/incidentes-registro.md`.
