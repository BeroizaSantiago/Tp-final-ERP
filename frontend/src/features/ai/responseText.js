/** Quita el énfasis Markdown de las respuestas mostradas como texto plano. */
export function responseText(text) {
  return text?.replace(/(\*{2,3})([^*\n]+)\1/g, '$2') ?? ''
}
