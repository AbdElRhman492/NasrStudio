export function startApp(options?: { port?: number; language?: 'en' | 'ar' }): Promise<{ url: string; stop: () => Promise<void> }>;
