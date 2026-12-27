import type { Locale } from '../types/i18n';
import type { HelpContent } from '../types/i18n';

const english: HelpContent = {
  title: 'Help',
  subtitle: 'Learn how to use BulletPlanner',
  onThisPage: 'On This Page',
  then: 'then',
  sections: [
    {
      id: 'welcome',
      title: 'Welcome',
      paragraphs: ['BulletPlanner is a Bullet Journal-inspired task manager designed to help you organize your day with focus and clarity. It supports daily planning, habit tracking, collections, and works offline.'],
    },
    {
      id: 'getting-started',
      title: 'Getting Started',
      items: [
        "Creating tasks: Type in the task input at the bottom of any page and press Enter. Use the Quick Add shortcut (Q) for natural-language dates, such as 'tomorrow' or 'next Monday'.",
        'Completing tasks: Click the bullet to mark a task done. It becomes × with a line-through.',
        'Editing: Click any task to edit inline. Press Enter to save or Esc to cancel.',
        'Task types: Tasks show a • bullet. Notes show a – dash; press - in an empty input to create one.',
      ],
    },
    {
      id: 'views',
      title: 'Views',
      items: [
        "Daily: Browse scheduled tasks with the week selector in List or Kanban, or use Monthly for a full month. List includes today's tasks, overdue items, and the remaining days of the selected week.",
        'Inbox: The default capture spot for tasks not yet assigned to a collection.',
        'Monthly: A ledger-style month view. Each day is a row showing its date and notes.',
        'History: Open it from the Planner menu to see what you, your agents and the people you share with changed.',
      ],
    },
    {
      id: 'habits',
      title: 'Habits',
      items: [
        'Track daily habits in Timeline view or Calendar view.',
        'Click a dot to log completion. Consecutive days form an unbroken chain connected by a visible line.',
        'Organize habits into groups and nest sub-habits under parent habits.',
      ],
    },
    {
      id: 'collections',
      title: 'Collections & Tags',
      items: [
        'Create collections to group related tasks. Collections can be nested up to four levels deep.',
        'Drag tasks onto Inbox in the top bar to move them out of a collection.',
        'Add #label tags to classify tasks.',
        'Custom fields: open a task and choose Add field to attach a PR, a branch or a design. Give the field a link template, such as https://github.com/org/repo/pull/{value}, and its chip opens the right page. A color makes its chips easy to spot. Add the same field again to attach a second PR.',
        'A field can work in all your collections or in only one. Fields of a shared collection can be changed by everyone in it.',
      ],
    },
    {
      id: 'settings',
      title: 'Settings',
      items: [
        'Choose the app language and how your calendar handles time zones and week starts.',
        'Choose your font, toggle the dot-grid background, switch between beige, white, dark or automatic (follows your system), or enable small caps.',
      ],
    },
    {
      id: 'ai-agents',
      title: 'AI Agents & API',
      items: [
        'Create an API token in Settings > Integrations. Read only tokens can look; Read & write tokens can also add, edit, complete and delete tasks and log habits.',
        'BulletPlanner speaks MCP: copy the Claude Code command or JSON config from Settings > Integrations into Claude Code, Claude Desktop, Cursor or VS Code, then ask things like "what is on my plate today?".',
        'Changes made by an agent appear live in every open tab. Revoke a token at any time to cut its agent off.',
      ],
    },
    {
      id: 'smart-dates',
      title: 'Smart Date Recognition',
      paragraphs: [
        'Type a date phrase anywhere you add a task - Quick Add, Daily, Inbox, or a Collection - and BulletPlanner reads it out of the title, sets the due date, and removes the phrase from the task text. Phrases that imply a repeating schedule also set up recurrence.',
      ],
      items: [
        'today, tomorrow, yesterday',
        'monday, tuesday, wednesday, thursday, friday, saturday, sunday - nearest upcoming occurrence',
        'next monday (or any weekday) - the following week\'s occurrence',
        'in 3 days (any number of days)',
        'next week',
        'every day - recurring daily',
        'every week - recurring weekly',
        'every month - recurring monthly, same day of month as today',
        'every monday (or any weekday) - recurring weekly on that weekday',
      ],
    },
  ],
  shortcutsTitle: 'Keyboard Shortcuts',
  shortcuts: [
    { keys: ['Q'], label: 'Quick add task' },
    { keys: ['/'], label: 'Search' },
    { keys: ['?'], label: 'Toggle help dialog' },
    { keys: ['G', 'I'], label: 'Go to Inbox' },
    { keys: ['G', 'D'], label: 'Go to Daily' },
    { keys: ['G', 'M'], label: 'Go to Monthly' },
    { keys: ['G', 'H'], label: 'Go to Habits' },
    { keys: ['G', 'S'], label: 'Go to Settings' },
    { keys: ['G', 'C'], label: 'Expand or collapse collections' },
    { keys: ['↑', '↓'], label: 'Navigate tasks' },
    { keys: ['Enter'], label: 'Edit selected task' },
    { keys: ['Space'], label: 'Toggle completion' },
    { keys: ['Tab'], label: 'Indent task' },
    { keys: ['Esc'], label: 'Close dialog' },
  ],
};

const portugueseBrazil: HelpContent = {
  title: 'Ajuda',
  subtitle: 'Aprenda a usar o BulletPlanner',
  onThisPage: 'Nesta página',
  then: 'depois',
  sections: [
    {
      id: 'welcome',
      title: 'Boas-vindas',
      paragraphs: ['O BulletPlanner é um gerenciador de tarefas inspirado no Bullet Journal para organizar seu dia com foco e clareza. Ele oferece planejamento diário, acompanhamento de hábitos, coleções e funcionamento offline.'],
    },
    {
      id: 'getting-started',
      title: 'Primeiros passos',
      items: [
        "Criar tarefas: Digite no campo de tarefas no fim de qualquer página e pressione Enter. Use o atalho de adição rápida (Q) para datas em linguagem natural, como 'amanhã' ou 'próxima segunda-feira'.",
        'Concluir tarefas: Clique no marcador para concluir uma tarefa. Ele vira × e o texto fica riscado.',
        'Editar: Clique em uma tarefa para editar. Pressione Enter para salvar ou Esc para cancelar.',
        'Tipos de item: Tarefas usam o marcador •. Notas usam –; pressione - em um campo vazio para criar uma.',
      ],
    },
    {
      id: 'views',
      title: 'Visualizações',
      items: [
        'Diário: Use o seletor de semana para ver os dias agendados em Lista ou Kanban, ou a visão Mensal para um mês inteiro. A Lista inclui hoje, tarefas atrasadas e os dias restantes da semana selecionada.',
        'Caixa de entrada: Local padrão para capturar tarefas ainda sem coleção.',
        'Mensal: Visão do mês em formato de registro, com datas e notas.',
        'Histórico: Abra pelo menu do Planner para ver o que você, seus agentes e quem compartilha com você alteraram.',
      ],
    },
    {
      id: 'habits',
      title: 'Hábitos',
      items: [
        'Acompanhe hábitos na linha do tempo ou no calendário.',
        'Clique em um ponto para registrar a conclusão. Dias consecutivos formam uma corrente visível.',
        'Organize hábitos em grupos e aninhe sub-hábitos.',
      ],
    },
    {
      id: 'collections',
      title: 'Coleções e etiquetas',
      items: [
        'Crie coleções para agrupar tarefas relacionadas. Elas podem ter até quatro níveis.',
        'Arraste tarefas para a Caixa de entrada na barra superior para removê-las de uma coleção.',
        'Adicione etiquetas como #etiqueta para classificar tarefas.',
        'Campos personalizados: abra uma tarefa e escolha Adicionar campo para anexar um PR, uma branch ou um design. Dê ao campo um modelo de link, como https://github.com/org/repo/pull/{value}, e o chip abre a página certa. Uma cor deixa os chips fáceis de achar. Adicione o mesmo campo de novo para anexar um segundo PR.',
        'Um campo pode valer em todas as suas coleções ou em apenas uma. Os campos de uma coleção compartilhada podem ser alterados por todos que participam dela.',
      ],
    },
    {
      id: 'settings',
      title: 'Configurações',
      items: [
        'Escolha o idioma e como o calendário lida com fuso horário e início da semana.',
        'Escolha a fonte, alterne os pontos do fundo, use bege, branco, escuro ou automático (segue o sistema) e ative versaletes.',
      ],
    },
    {
      id: 'ai-agents',
      title: 'Agentes de IA e API',
      items: [
        'Crie um token de API em Configurações > Integrações. Tokens somente leitura podem consultar; tokens de leitura e escrita também criam, editam, concluem e excluem tarefas e registram hábitos.',
        'O BulletPlanner fala MCP: copie o comando do Claude Code ou a configuração JSON de Configurações > Integrações para o Claude Code, Claude Desktop, Cursor ou VS Code e pergunte coisas como "o que tenho para hoje?".',
        'Mudanças feitas por um agente aparecem ao vivo em todas as abas abertas. Revogue um token a qualquer momento para desconectar o agente.',
      ],
    },
    {
      id: 'smart-dates',
      title: 'Reconhecimento inteligente de datas',
      paragraphs: [
        'Digite uma data em qualquer lugar onde você cria uma tarefa - Adição rápida, Diário, Caixa de entrada ou uma Coleção - e o BulletPlanner reconhece a frase no título, define a data de vencimento e remove a frase do texto da tarefa. Frases que indicam repetição também configuram a recorrência.',
      ],
      items: [
        'hoje, amanhã, ontem',
        'segunda, terça, quarta, quinta, sexta, sábado, domingo (com ou sem "-feira") - próxima ocorrência',
        'próxima segunda-feira (ou qualquer dia) - ocorrência da semana seguinte',
        'em 3 dias (qualquer número de dias)',
        'próxima semana',
        'todo dia / todos os dias - recorrência diária',
        'toda semana - recorrência semanal',
        'todo mês - recorrência mensal, no mesmo dia do mês de hoje',
        'todo domingo (ou qualquer dia) - recorrência semanal nesse dia',
        'todo dia 15 (qualquer número de 1 a 31) - recorrência mensal nesse dia do mês',
      ],
    },
  ],
  shortcutsTitle: 'Atalhos do teclado',
  shortcuts: [
    { keys: ['Q'], label: 'Adicionar tarefa rapidamente' },
    { keys: ['/'], label: 'Buscar' },
    { keys: ['?'], label: 'Alternar ajuda' },
    { keys: ['G', 'I'], label: 'Ir para a Caixa de entrada' },
    { keys: ['G', 'D'], label: 'Ir para o Diário' },
    { keys: ['G', 'M'], label: 'Ir para o Mensal' },
    { keys: ['G', 'H'], label: 'Ir para Hábitos' },
    { keys: ['G', 'S'], label: 'Ir para Configurações' },
    { keys: ['G', 'C'], label: 'Expandir ou recolher coleções' },
    { keys: ['↑', '↓'], label: 'Navegar pelas tarefas' },
    { keys: ['Enter'], label: 'Editar tarefa selecionada' },
    { keys: ['Space'], label: 'Alternar conclusão' },
    { keys: ['Tab'], label: 'Recuar tarefa' },
    { keys: ['Esc'], label: 'Fechar janela' },
  ],
};

export const helpContent: Record<Locale, HelpContent> = {
  en: english,
  'pt-BR': portugueseBrazil,
};
