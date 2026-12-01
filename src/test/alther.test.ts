import { describe, expect, it } from "vitest";
import { generateCliRuntimeJs, generateInstallPs1, generateInstallSh } from "@/lib/alther/cli-bundle";
import { runAlther } from "@/lib/alther/interpreter";
import type { ConsoleEntry, WorldAdapter, WorldEntitySpec } from "@/lib/alther/types";

describe("Alther Language Runtime", () => {
  it("executes C++ structs, loops, ++, and Python/Lua for-in with interpolation", async () => {
    const logs: ConsoleEntry[] = [];
    const res = await runAlther(
      `
      struct Vec2 {
        fn init(float x, float y) { self.x = x; self.y = y; }
        fn sum() { return self.x + self.y; }
      }
      auto v = Vec2(10, 15);
      int total = v.sum();
      for (int i = 0; i < 3; i++) { total++; }
      auto bonus = [2, 3];
      for b in bonus { total += b; }
      print("Total={total}");
      `,
      { onLog: (e) => logs.push(e) },
    );
    expect(res.ok).toBe(true);
    expect(logs.map((l) => l.text)).toEqual(["Total=33"]);
  });

  it("trains a Naive Bayes classifier and runs an AI agent calling custom Alther tools", async () => {
    const logs: ConsoleEntry[] = [];
    const res = await runAlther(
      `
      auto m = ai::train([
        { text: "spawn dragon boss sword", label: "game" },
        { text: "invoice tax revenue", label: "finance" }
      ]);
      auto p = ai::predict(m, "spawn dragon");
      print(p.label);

      fn calc_power(int base, int mult) { return base * mult; }
      auto bot = ai::agent({
        name: "Nova",
        tools: { calc_power: calc_power }
      });
      bot.ask("use calc_power with 12 and 4");
      `,
      { onLog: (e) => logs.push(e) },
    );
    expect(res.ok).toBe(true);
    expect(logs[0]?.text).toBe("game");
    expect(logs[1]?.text).toContain("48");
    expect(res.agents.length).toBe(1);
  });

  it("spawns and updates 3D world entities and runs on_frame callbacks", async () => {
    const spawned: WorldEntitySpec[] = [];
    const updated: WorldEntitySpec[] = [];
    let frameCb: ((dt: number) => Promise<void>) | null = null;

    const mockWorld: WorldAdapter = {
      clear: () => {},
      setSky: () => {},
      setCamera: () => {},
      lookAt: () => {},
      setHud: () => {},
      addLight: () => {},
      spawn: (s) => spawned.push(s),
      update: (s) => updated.push(s),
      destroy: () => {},
      onFrame: (cb) => { frameCb = cb; },
      isKeyDown: (k) => k === "d",
    };

    const logs: ConsoleEntry[] = [];
    const res = await runAlther(
      `
      auto hero = world::cube({ x: 0, y: 0, z: 0 });
      world::on_frame(fn(dt) {
        if (input::key("d")) { hero.x += 10 * dt; }
      });
      `,
      { world: mockWorld, onLog: (e) => logs.push(e) },
    );

    expect(res.ok).toBe(true);
    expect(res.has3D).toBe(true);
    expect(spawned.length).toBe(1);
    expect(frameCb).not.toBeNull();
    await frameCb!(0.5);
    expect(updated[updated.length - 1]?.x).toBe(5);
  });

  it("generates valid PowerShell, shell installers, and CLI runtime", () => {
    const ps1 = generateInstallPs1("https://alther.example.com");
    const sh = generateInstallSh("https://alther.example.com");
    const cli = generateCliRuntimeJs();
    expect(ps1).toContain("https://alther.example.com/api/public/alther-cli");
    expect(ps1).toContain("alther.cmd");
    expect(sh).toContain("https://alther.example.com/api/public/alther-cli");
    expect(cli).toContain("#!/usr/bin/env node");
    expect(cli).toContain("alther run");
  });
});