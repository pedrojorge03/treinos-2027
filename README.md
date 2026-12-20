# Treinos 2027

Registro pessoal de treinos e dieta, feito para usar no celular.

- **Hoje**: treino planejado do dia, check diário, semana em bolinhas e resumo do ano.
- **Treino**: registro de séries (kg × reps) no estilo Hevy, com coluna "Anterior", descanso, recordes e histórico. Biblioteca de exercícios com criação de exercícios próprios.
- **Dieta**: registro do que foi comido em cada refeição, com **calorias estimadas por refeição e no dia** (meta opcional) e tudo editável: nome, horário e alimentos de cada refeição, opções, ordem, refeições livres e "meus alimentos". Envie o PDF do plano alimentar e o app lê as refeições, opções e orientações; um PDF novo substitui o plano anterior (os registros antigos continuam salvos).
- **Progresso**: calendário, estatísticas (meta de 5 treinos por semana, 246 no plano de 2027) e **Metas** pessoais livres: sequências (100 dias sem…), contagens por dia/semana/mês/ano (manuais ou automáticas a partir de treinos e dieta) e valores com alvo (peso, medidas). Registros fora do plano de 2027 ficam no histórico, mas não contam na meta.
- **Ajustes**: dados reais × modo teste (espaços separados, com opção de apagar só os dados de teste), backup, preferências.

Plano: 10/01/2027 a 20/12/2027, semana de domingo a sábado.

## Privacidade

Tudo fica no `localStorage`/IndexedDB do navegador. O PDF do plano alimentar é lido no próprio aparelho (pdf.js) e **nunca é enviado a nenhum servidor**. Este repositório é público e não contém nenhum dado pessoal.

## Modo teste

Antes de 10/01/2027: Ajustes > Ligar modo teste (ou o botão na tela Hoje). Simula o plano em andamento com dados separados dos reais. Também funciona com `?hoje=AAAA-MM-DD` no endereço.

## Código

Site estático, sem build. `logic.js` (contas), `diet.js` (leitura do PDF), `exercises.js` (biblioteca), `app.js` (núcleo), `treino.js`, `dieta.js`, `sw.js` (funciona offline). `vendor/` tem o pdf.js (Apache-2.0).

## Tudo editável

- **Agenda**: calendário normal de 2020 a 2100 (independente do plano): dias passados tracejados, próximos em cinza, treino feito, treino programado, compromissos e **feriados** (nacionais, móveis e, se quiser, do Distrito Federal); a semana em Hoje é navegável (dias passados e futuros); programar a semana; compromissos com hora e repetição; metas do dia confirmáveis ali.
- **Treino** tem 3 seções: **Treinar** (meus treinos e meus cardios, no mesmo formato: registrar/iniciar, lápis, novo), **Histórico** completo (busca, filtros e totais por mês) e **Exercícios** (criar, editar e excluir qualquer um, inclusive os que já vêm prontos).
- **Treinos**: criar treinos próprios (ficam fixos na lista), renomear, excluir (inclusive os 4 que já vêm prontos, com opção de restaurar); editar a rotina da semana (qual treino em cada dia, horário e detalhe); tipos de atividade próprios; exercícios próprios.
- **Plano/meta de treinos** (Progresso › Metas): nome, treinos por semana, datas de início e fim.
- **Dieta**: nome, horário, opções e alimentos de cada refeição e as seções de texto do plano; adicionar, mover e excluir refeições; meta de calorias; alimentos próprios.
- **Ajustes**: preferências (vibração, tela ligada, descanso automático, calorias), telas visíveis em Hoje e Estatísticas, lembrete de backup, backup e importação por partes, modo teste (vazio ou com cópia dos dados reais).
