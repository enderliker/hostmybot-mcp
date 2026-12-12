import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { expect, it, vi } from "vitest";
import { PterodactylClient } from "../src/client.js";
import { createHostMyBotServer } from "../src/index.js";

it("publishes all four boolean annotations on every tool", async () => {
  const fetchMock = vi.fn<typeof fetch>();
  const api = new PterodactylClient({ apiKey: "ptlc_test", baseUrl: "https://panel.example" }, fetchMock);
  const server = createHostMyBotServer(api);
  const client = new Client({ name: "annotation-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const annotations = new Map<string, Tool["annotations"]>();
    let cursor: string | undefined;
    do {
      const page = await client.listTools({ cursor });
      for (const tool of page.tools) annotations.set(tool.name, tool.annotations);
      cursor = page.nextCursor;
    } while (cursor !== undefined);

    expect(annotations.size).toBeGreaterThanOrEqual(65);
    for (const [name, hints] of annotations) {
      expect(hints, name).toMatchObject({
        readOnlyHint: expect.any(Boolean),
        destructiveHint: expect.any(Boolean),
        idempotentHint: expect.any(Boolean),
        openWorldHint: expect.any(Boolean),
      });
    }

    expect(annotations.get("list_servers")).toMatchObject({
      readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
    });
    expect(annotations.get("create_backup")).toMatchObject({
      readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false,
    });
    expect(annotations.get("write_file")).toMatchObject({
      readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false,
    });
    expect(annotations.get("pull_remote_file")).toMatchObject({
      readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    await Promise.all([client.close(), server.close()]);
  }
});
