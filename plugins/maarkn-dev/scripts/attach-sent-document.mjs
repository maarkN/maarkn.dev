#!/usr/bin/env node
/**
 * Attaches the PDF a recruiter received to an application, through the MCP
 * tool `attach_sent_document`, with the address and the key of the environment
 * (MAARKN_MCP_URL, MAARKN_MCP_KEY).
 *
 * The tool takes the file in base64, and a resume of 150 kB is 200 thousand
 * characters, more than a model copies faithfully into a call. This script
 * reads the file and makes the same call the MCP server would receive. Every
 * rule (PDF only, the size cap, the cap per application, the application must
 * exist) stays on the server, which answers with the tool's own message.
 *
 * Usage:
 *   node attach-sent-document.mjs --folder "<folderName>" --kind cv|cover_letter \
 *     --sent-at YYYY-MM-DD <file.pdf>
 *
 * Exit codes: 0 attached (or already there), 1 refused by the server, 2 usage
 * or environment. The key is never printed.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";

function fail(message, code = 2) {
  console.error(message);
  process.exit(code);
}

const { values, positionals } = (() => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        folder: { type: "string" },
        kind: { type: "string" },
        "sent-at": { type: "string" },
      },
    });
  } catch (error) {
    return fail(`Usage error: ${error.message}`);
  }
})();

const url = process.env.MAARKN_MCP_URL ?? "";
const key = process.env.MAARKN_MCP_KEY ?? "";
const missing = [!url && "MAARKN_MCP_URL", !key && "MAARKN_MCP_KEY"].filter(Boolean);
if (missing.length > 0) fail(`Missing environment variable: ${missing.join(", ")}. Nothing was sent.`);

const file = positionals[0];
if (!values.folder || !values.kind || !values["sent-at"] || !file || positionals.length > 1) {
  fail(
    'Usage: node attach-sent-document.mjs --folder "<folderName>" --kind cv|cover_letter --sent-at YYYY-MM-DD <file.pdf>'
  );
}

let content;
try {
  content = readFileSync(file);
} catch (error) {
  fail(`Cannot read ${file}: ${error.code ?? error.message}. Nothing was sent.`);
}

const body = {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: {
    name: "attach_sent_document",
    arguments: {
      folderName: values.folder,
      kind: values.kind,
      fileName: basename(file),
      sentAt: values["sent-at"],
      contentBase64: content.toString("base64"),
    },
  },
};

let response;
try {
  response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(body),
  });
} catch (error) {
  fail(`Could not reach ${url}: ${error.cause?.code ?? error.message}. Nothing was sent.`);
}

const text = await response.text();
let answer;
try {
  answer = JSON.parse(text);
} catch {
  fail(`The server answered HTTP ${response.status} without JSON: ${text.slice(0, 300)}`, 1);
}

if (answer.error) fail(`Refused (HTTP ${response.status}): ${answer.error.message}`, 1);
const result = answer.result ?? {};
const output = (result.content ?? []).map((block) => block.text).join("\n");
if (result.isError) fail(`Refused: ${output}`, 1);
console.log(output);
