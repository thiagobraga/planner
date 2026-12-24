export const customFieldsEnglish = {
  'customFields.title': 'Fields',
} as const;

export const customFieldsPortuguese = {
  'customFields.title': 'Campos',
} satisfies Record<keyof typeof customFieldsEnglish, string>;
