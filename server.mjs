import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { classify } from "./mock-ai.mjs";

const html = await readFile(new URL("./index.html", import.meta.url));

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function handleTriage(request, response) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json(response, 400, { status: "invalid_input" });
  }

  const result = await triage(body);
  return json(response, result.statusCode, result.body);
}

export async function triage(body) {
  if (typeof body?.text !== "string" || body.text.trim() === "") {
    return { statusCode: 400, body: { status: "invalid_input" } };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 300);

  try {
    const result = JSON.parse(await classify(body.text, { signal: controller.signal }));
    const validTopics = new Set(["delivery", "pricing", "other"]);
    if (!validTopics.has(result?.topic) || typeof result?.draft !== "string" || result.draft.trim() === "") {
      throw new Error("Invalid model response");
    }
    return {
      statusCode: 200,
      body: { status: "ready", topic: result.topic, draft: result.draft },
    };
  } catch {
    return {
      statusCode: 200,
      body: { status: "manual_review", topic: null, draft: null },
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function createAppServer() {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    if (request.method !== "POST" || request.url !== "/api/triage") {
      return json(response, 404, { status: "not_found" });
    }
    try {
      await handleTriage(request, response);
    } catch {
      json(response, 500, { status: "server_error" });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createAppServer().listen(Number(process.env.PORT || 3000), "127.0.0.1");
}
