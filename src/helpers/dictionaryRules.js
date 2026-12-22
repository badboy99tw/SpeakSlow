const CJK = "\\u3400-\\u9fff";

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Build the search pattern for one dictionary entry. */
function entryPattern(original, replacement) {
  // Speech models are not consistent about the space between Chinese and English.
  // An English word must match as a full word. Ann -> Anne must not change Annual.
  const start = /^[A-Za-z0-9]/.test(original) ? "(?<![A-Za-z0-9])" : "";
  const end = /[A-Za-z0-9]$/.test(original) ? "(?![A-Za-z0-9])" : "";
  const source = start + escapeRegExp(original)
    .replace(new RegExp(`([${CJK}])\\s*(?=[A-Za-z])|([A-Za-z])\\s*(?=[${CJK}])`, "g"), "$1$2\\s*") + end;
  // 聲慢 -> 聲聲慢 must not change text that is already 聲聲慢. Match the full word first.
  const contains = replacement.length > original.length
    && replacement.toLowerCase().includes(original.toLowerCase());
  return new RegExp(contains ? `${escapeRegExp(replacement)}|${source}` : source, "gi");
}

function applyEntries(text, entries) {
  return entries.reduce(
    // A function keeps "$" in the replacement as plain text.
    (result, { original, replacement }) => result.replace(entryPattern(original, replacement), () => replacement),
    text
  );
}

/** Put one space between Chinese characters and English words. Numbers do not change. */
function spaceChineseEnglish(text) {
  return text
    .replace(new RegExp(`([${CJK}])(?=[A-Za-z])`, "g"), "$1 ")
    .replace(new RegExp(`([A-Za-z][A-Za-z0-9+#]*)(?=[${CJK}])`, "g"), "$1 ");
}

module.exports = { applyEntries, spaceChineseEnglish };
