// Recherche des contenus iCalendar dans le source brut d'un message (secours
// quand l'invitation n'est pas une pièce jointe mais une partie text/calendar).
(function (root) {
  function bytesFromBinary(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function parseHeaders(block) {
    const headers = {};
    const unfolded = block.replace(/\r?\n[ \t]+/g, " ");
    for (const line of unfolded.split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx > 0) headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
    }
    return headers;
  }

  function param(value, name) {
    const m = new RegExp("(?:^|;)\\s*" + name + "\\s*=\\s*(?:\"([^\"]*)\"|([^;\\s]*))", "i").exec(value || "");
    return m ? (m[1] !== undefined ? m[1] : m[2]) : "";
  }

  function decodeBody(body, encoding, charset) {
    const enc = (encoding || "").trim().toLowerCase();
    let bytes;
    if (enc === "base64") {
      bytes = bytesFromBinary(atob(body.replace(/[^A-Za-z0-9+/=]/g, "")));
    } else if (enc === "quoted-printable") {
      const s = body
        .replace(/=\r?\n/g, "")
        .replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      bytes = bytesFromBinary(s);
    } else {
      bytes = bytesFromBinary(body);
    }
    try {
      return new TextDecoder(charset || "utf-8").decode(bytes);
    } catch (e) {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }

  function findCalendarParts(raw, out) {
    out = out || [];
    const sep = /\r?\n\r?\n/.exec(raw);
    if (!sep) return out;
    const headers = parseHeaders(raw.slice(0, sep.index));
    const body = raw.slice(sep.index + sep[0].length);
    const ct = headers["content-type"] || "text/plain";
    const type = ct.split(";")[0].trim().toLowerCase();
    const name = param(ct, "name") || param(headers["content-disposition"], "filename");

    if (type.startsWith("multipart/")) {
      const boundary = param(ct, "boundary");
      if (boundary) {
        const segments = body.split("--" + boundary);
        for (let i = 1; i < segments.length; i++) {
          if (segments[i].startsWith("--")) break;
          findCalendarParts(segments[i].replace(/^[ \t]*\r?\n/, ""), out);
        }
      }
    } else if (type === "message/rfc822") {
      findCalendarParts(body, out);
    } else if (type === "text/calendar" || type === "application/ics" || /\.ics$/i.test(name)) {
      const ics = decodeBody(body, headers["content-transfer-encoding"], param(ct, "charset"));
      if (ics.includes("BEGIN:VCALENDAR")) out.push({ name, ics });
    }
    return out;
  }

  root.PCICS_findCalendarParts = findCalendarParts;
})(typeof globalThis !== "undefined" ? globalThis : this);
