// Throwaway: one lint error (a type assertion) and one type error, to see CI annotate both.
export const muirZzLintProbe = JSON.parse('1') as number;
export const muirZzTypeProbe: number = 'not a number';
