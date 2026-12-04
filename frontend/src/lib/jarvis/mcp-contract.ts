/** Maximum MCP tools exposed per Jarvis model request to stay within provider anyOf schema limits. */
export const MAX_JARVIS_MCP_TOOLS = 12;
/** Existing Smeta MCP reads, ordered by priority (top MAX_JARVIS_MCP_TOOLS exposed to Jarvis model). No SQL, actor switching, or confirmation is a Jarvis model tool. */
export const SMETA_MCP_READS = ['obyektlar', 'obyekt_holat', 'qator', 'qator_qidir', 'f2_royxat', 'f2',
  'f2_jami', 'pereraschet', 'nakopitelniy', 'ostatka', 'fakt_jurnal', 'normativ_qidir',
  'shartnoma_moslash', 'slichitelniy', 'yoyilma', 'snapshot_royxat', 'snapshot_farq', 'transport_tekshir', 'search', 'fetch'] as const;
/** Full MCP reads include mixed estimate/actual/certified money and document data. */
export const SMETA_MCP_PERMISSIONS = ['smeta.read', 'f2.read', 'fakt.read', 'document.read', 'narx.read'] as const;
