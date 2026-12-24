export const customFieldsEnglish = {
  'customFields.title': 'Fields',
  'customFields.add': 'Add field',
  'customFields.edit': 'Edit {{name}}',
  'customFields.noneToAdd': 'No other fields to add.',
  'customFields.loadFailed': 'Could not load your fields.',
  'customFields.saveFailed': 'Could not save the change.',
  'customFields.value': 'Value',
  'customFields.link': 'Link (optional)',
  'customFields.linkHelp': "Opens instead of the field's own link.",
  'customFields.clear': 'Clear value',
} as const;

export const customFieldsPortuguese = {
  'customFields.title': 'Campos',
  'customFields.add': 'Adicionar campo',
  'customFields.edit': 'Editar {{name}}',
  'customFields.noneToAdd': 'Nenhum outro campo para adicionar.',
  'customFields.loadFailed': 'Não foi possível carregar seus campos.',
  'customFields.saveFailed': 'Não foi possível salvar a alteração.',
  'customFields.value': 'Valor',
  'customFields.link': 'Link (opcional)',
  'customFields.linkHelp': 'Abre no lugar do link do campo.',
  'customFields.clear': 'Limpar valor',
} satisfies Record<keyof typeof customFieldsEnglish, string>;
