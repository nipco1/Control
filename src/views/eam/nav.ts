/** امضای مشترک تابع مسیریابی پوسته اصلی */
export type NavParams = Record<string, string | number | undefined>;
export type NavFn = (name: string, params?: NavParams) => void;
