export interface AltherExample {
  id: string;
  title: string;
  tag: "3D Game" | "AI" | "3D Engine" | "Core";
  filename: string;
  code: string;
}

export const ALTHER_EXAMPLES: AltherExample[] = [
  {
    id: "neon-collector",
    title: "3D Neon Collector",
    tag: "3D Game",
    filename: "neon_collector.al",
    code: `// Alther 3D Game — Move with WASD or Arrow Keys!
world::sky("#090e18");
world::camera(0, 7.5, 11.5);
world::look_at(0, 0, 0);
world::light({ type: "point", x: 0, y: 10, z: 4, color: "#9aff6b", intensity: 2.2 });

// Arena floor
auto floor = world::plane({ y: -0.6, sx: 16, sy: 16, color: "#151d2c" });
floor.rx = -1.5708;

// Player ship
auto player = world::cube({ x: 0, y: 0, z: 3, size: 0.9, color: "#8df766", emissive: "#1f5a12" });

// Collectible energy core & drifting sentinel
auto orb = world::sphere({ x: 2.5, y: 0.2, z: -2, size: 0.55, color: "#4de1ff", emissive: "#0d5d73" });
auto hazard = world::cylinder({ x: -3, y: 0.4, z: -1, sx: 0.65, sy: 1.8, sz: 0.65, color: "#ff5c6c", emissive: "#691421" });

int score = 0;
float speed = 6.2;
float t = 0;

print("Alther 3D Engine booted — click viewport and use WASD / Arrows");
world::hud("SCORE: 0  |  WASD / ARROWS to fly");

world::on_frame(fn(dt) {
  t += dt;

  if (input::key("a") || input::key("ArrowLeft"))  { player.x -= speed * dt; }
  if (input::key("d") || input::key("ArrowRight")) { player.x += speed * dt; }
  if (input::key("w") || input::key("ArrowUp"))    { player.z -= speed * dt; }
  if (input::key("s") || input::key("ArrowDown"))  { player.z += speed * dt; }

  player.x = math::clamp(player.x, -6.5, 6.5);
  player.z = math::clamp(player.z, -6.5, 6.5);
  player.ry += dt * 1.4;

  // Animate orb & patrol hazard
  orb.y = 0.35 + math::sin(t * 3.5) * 0.28;
  orb.ry += dt * 2.5;
  hazard.x = math::sin(t * 1.6) * 4.5;
  hazard.ry -= dt * 2.0;

  // Collect orb
  if (player.distance_to(orb) < 1.25) {
    score++;
    orb.x = math::random(-5.5, 5.5);
    orb.z = math::random(-5.5, 5.5);
    print("Collected core! Score = {score}");
    world::hud("SCORE: {score}  |  WASD / ARROWS to fly");
  }

  // Hazard knockback
  if (player.distance_to(hazard) < 1.15) {
    score = math::max(0, score - 1);
    player.x = 0;
    player.z = 4.5;
    world::hud("HIT! SCORE: {score}  |  Dodge the red pillar");
  }
});`,
  },
  {
    id: "custom-ai",
    title: "Custom AI Agent + ML",
    tag: "AI",
    filename: "custom_ai.al",
    code: `// Build custom AI agents with Alther tool functions + trainable ML

// 1. Train a real Naive Bayes intent classifier in 5 lines
auto model = ai::train([
  { text: "spawn dragon boss sword attack", label: "game_action" },
  { text: "build 3d cube shader light", label: "game_action" },
  { text: "calculate profit budget invoice tax", label: "finance" },
  { text: "monthly revenue cost forecast", label: "finance" },
  { text: "hello how are you help", label: "chat" }
]);

auto pred = ai::predict(model, "spawn a glowing 3d boss");
print("ML Prediction -> {pred.label} (confidence: {pred.confidence})");

// 2. Semantic vector similarity
float sim = ai::similarity("3d game engine graphics", "real time 3d rendering");
print("Semantic similarity: {sim}");

// 3. Custom Alther functions exposed as AI tools
fn calc_dps(float dmg, float rate) {
  return math::round(dmg * rate * 10) / 10;
}

fn loot_drop(int level) {
  auto tiers = ["Common", "Rare", "Mythic", "Alther Relic"];
  int idx = math::min(3, math::floor(level / 10));
  return "Lv.{level} Drop -> " + tiers[idx];
}

// 4. Create your custom AI agent (try chatting with it below!)
auto strategist = ai::agent({
  name: "Astra",
  role: "Game Systems AI",
  system: "Use registered Alther tools to balance weapons and loot.",
  tools: {
    calc_dps: calc_dps,
    loot_drop: loot_drop
  },
  rules: {
    "status": "All neural weights and Alther tools online."
  }
});

strategist.ask("run calc_dps for 48 damage at 2.5 speed");
strategist.ask("roll loot_drop for level 32");
strategist.ask("status check");`,
  },
  {
    id: "orbital-3d",
    title: "3D Orbital Engine",
    tag: "3D Engine",
    filename: "orbital_engine.al",
    code: `// Procedural 3D Solar System using Alther structs + 3D engine
world::sky("#060912");
world::camera(0, 10, 15);
world::look_at(0, 0, 0);
world::light({ type: "point", x: 0, y: 0, z: 0, color: "#ffcf6e", intensity: 3.2 });

auto sun = world::sphere({ x: 0, y: 0, z: 0, size: 1.8, color: "#ffb84d", emissive: "#d96b14" });
auto ring = world::torus({ x: 0, y: 0, z: 0, sx: 6.2, sy: 6.2, sz: 0.4, color: "#2d3b54", wireframe: true });
ring.rx = 1.5708;

struct Planet {
  fn init(radius, speed, size, color) {
    self.radius = radius;
    self.speed = speed;
    self.angle = math::random(0, 6.28);
    self.mesh = world::sphere({ x: radius, y: 0, z: 0, size: size, color: color });
  }
  fn step(dt) {
    self.angle += self.speed * dt;
    self.mesh.x = math::cos(self.angle) * self.radius;
    self.mesh.z = math::sin(self.angle) * self.radius;
    self.mesh.ry += dt * 1.5;
  }
}

auto planets = [
  Planet(3.4, 1.35, 0.45, "#5ce1e6"),
  Planet(6.2, 0.78, 0.85, "#8df766"),
  Planet(9.1, 0.46, 0.65, "#ff7a59")
];

world::hud("Alther 3D Orbital Simulation — 3 procedural planets");
print("Spawned 3 orbiting planets via struct Planet");

world::on_frame(fn(dt) {
  sun.ry += dt * 0.4;
  for p in planets {
    p.step(dt);
  }
});`,
  },
  {
    id: "systems-core",
    title: "C++ Power, Lua Ease",
    tag: "Core",
    filename: "core_demo.al",
    code: `// C++ structs, loops & recursion with Python/Lua simplicity
struct Vec3 {
  fn init(float x, float y, float z) {
    self.x = x;
    self.y = y;
    self.z = z;
  }
  fn length() {
    return math::sqrt(self.x ** 2 + self.y ** 2 + self.z ** 2);
  }
}

auto v = Vec3(3, 4, 12);
float mag = v.length();
print("Vec3(3, 4, 12) magnitude = {mag}");

// Recursive function
fn fib(int n) {
  if (n <= 1) { return n; }
  return fib(n - 1) + fib(n - 2);
}

// C++-style for loop
auto seq = [];
for (int i = 0; i < 10; i++) {
  seq.push(fib(i));
}
print("Fibonacci(0..9): {seq}");

// Python/Lua-style for-in loop
int sum = 0;
for n in seq {
  sum += n;
}
print("Total sum = {sum}");`,
  },
];