export function testAdmin(): Promise<{
  email: string;
  token: string;
  id: string;
}>;
export function inbox(email: string, previous?: string): Promise<string>;
export function synthetic(label?: string): string;
export function identity(
  email?: string,
): Promise<{ email: string; token: string; id: string }>;
export function rest(
  path: string,
  token: string,
  payload?: object,
  method?: string,
): Promise<Response>;
