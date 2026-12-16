export const customerInteractionSettings = {
  appName: 'كنز اليمن',
  voiceTone: {
    pitch: 'medium',
    speed: 1.0,
    toneStyle: 'professional_warm',
    language: 'ar-YE',
  },
  customerInteractions: {
    enableAutoGreeting: true,
    greetingMessage: 'أهلاً بك في كنز اليمن، كيف يمكننا مساعدتك اليوم؟',
    responseTimeoutSeconds: 30,
    fallbackBehavior: 'transfer_to_human',
    feedbackCollection: {
      enabled: true,
      channels: ['voice', 'chat'],
      promptAfterSession: 'نتمنى أن نكون قد أفدناك، هل تقيم تجربتك معنا؟',
    },
  },
  uiConfig: {
    theme: 'cultural_gold_green',
    displayMode: 'card_view',
    showVisualFeedback: true,
  },
} as const;