# Treinos 2027

Registro pessoal de treinos e dieta, feito para usar no celular.

- **Hoje**: treino planejado do dia, check diário, semana em bolinhas e resumo do ano.
- **Treino**: registro de séries (kg × reps) no estilo Hevy, com coluna "Anterior", descanso, recordes e histórico. Biblioteca de exercícios com criação de exercícios próprios.
- **Dieta**: registro do que foi comido em cada refeição, com **calorias estimadas por refeição e no dia** (meta opcional) e tudo editável: nome, horário e alimentos de cada refeição, opções, ordem, refeições livres e "meus alimentos". Envie o PDF do plano alimentar e o app lê as refeições, opções e orientações; um PDF novo substitui o plano anterior (os registros antigos continuam salvos).
- **Progresso**: calendário e estatísticas (meta de 5 treinos por semana, 246 no plano).
- **Ajustes**: meta semanal, descanso, backup, modo teste.

Plano: 10/01/2027 a 20/12/2027, semana de domingo a sábado.

## Privacidade

Tudo fica no `localStorage`/IndexedDB do navegador. O PDF do plano alimentar é lido no próprio aparelho (pdf.js) e **nunca é enviado a nenhum servidor**. Este repositório é público e não contém nenhum dado pessoal.

## Modo teste

Antes de 10/01/2027: Ajustes > Ligar modo teste (ou o botão na tela Hoje). Simula o plano em andamento com dados separados dos reais. Também funciona com `?hoje=AAAA-MM-DD` no endereço.

## Código

Site estático, sem build. `logic.js` (contas), `diet.js` (leitura do PDF), `exercises.js` (biblioteca), `app.js` (núcleo), `treino.js`, `dieta.js`, `sw.js` (funciona offline). `vendor/` tem o pdf.js (Apache-2.0).
