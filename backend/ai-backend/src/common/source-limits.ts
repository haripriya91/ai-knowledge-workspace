// Extraction caps and provider context are distinct limits. Never truncate to fit.
export const DOCUMENT_CHAR_LIMIT = 120000;
export const URL_CHAR_LIMIT = 600000;
// Default Haiku 4.5 supports 200K context; reserve ample headroom for output/overhead.
export const URL_INPUT_TOKEN_LIMIT = 100000;
