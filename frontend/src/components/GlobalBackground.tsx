"use client";

export function GlobalBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 w-screen h-screen pointer-events-none z-0 overflow-hidden bg-[#071C1B]"
    >
      <img
        src="/bg-3d-core.jpg"
        alt=""
        className="w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#071C1B]/40 via-transparent to-[#071C1B]/60" />
    </div>
  );
}
