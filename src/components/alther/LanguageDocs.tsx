export function LanguageDocs() {
  const sections = [
    {
      title: "C++ Structure, Python/Lua Ease",
      accentClass: "text-primary",
      code: `int score = 0;
auto items = ["sword", "shield"];

struct Hero {
  fn init(str name) { self.name = name; }
  fn greet() { print("Hi {self.name}"); }
}

for (int i = 0; i < 3; i++) { score++; }
for item in items { print(item); }`,
    },
    {
      title: "Built-In Custom AI & ML",
      accentClass: "text-signal-ai",
      code: `auto clf = ai::train([
  { text: "attack boss", label: "combat" },
  { text: "buy potion", label: "shop" }
]);
auto res = ai::predict(clf, "boss fight");

auto bot = ai::agent({
  name: "Astra",
  tools: { roll: fn(n) { return n * 2; } }
});
bot.ask("roll 25");`,
    },
    {
      title: "Native 3D Game Engine",
      accentClass: "text-signal-3d",
      code: `world::sky("#090e18");
world::camera(0, 6, 10);
auto hero = world::cube({ color: "#8df766" });

world::on_frame(fn(dt) {
  if (input::key("d")) { hero.x += 5 * dt; }
  if (input::key("a")) { hero.x -= 5 * dt; }
  hero.ry += dt;
});`,
    },
  ];

  return (
    <section id="reference" className="border-t border-border py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Alther Quick Reference
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          Use C++ braces, <code className="text-foreground">struct</code>, optional types, and{" "}
          <code className="text-foreground">::</code> namespaces — without header files, boilerplate, or setup friction.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {sections.map((sec) => (
            <div key={sec.title} className="alther-panel flex flex-col overflow-hidden">
              <div className="border-b border-border bg-surface-elevated/50 px-4 py-2.5">
                <h3 className={`text-sm font-semibold ${sec.accentClass}`}>{sec.title}</h3>
              </div>
              <pre className="flex-1 overflow-x-auto bg-background/70 p-4 font-mono text-xs leading-6 text-foreground/90">
                <code>{sec.code}</code>
              </pre>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}