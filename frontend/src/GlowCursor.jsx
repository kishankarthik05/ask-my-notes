import { useEffect, useState } from "react";

export default function GlowCursor() {
  const [position, setPosition] = useState({ x: -100, y: -100 });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleMouseMove = (event) => {
      setPosition({ x: event.clientX, y: event.clientY });
      setVisible(true);
    };

    const handleMouseLeave = () => setVisible(false);
    const handleMouseEnter = () => setVisible(true);

    window.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);
    window.addEventListener("blur", handleMouseLeave);
    window.addEventListener("focus", handleMouseEnter);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
      window.removeEventListener("blur", handleMouseLeave);
      window.removeEventListener("focus", handleMouseEnter);
    };
  }, []);

  return (
    <>
      <div
        className="ambient-glow"
        style={{
          left: position.x,
          top: position.y,
          opacity: visible ? 1 : 0,
        }}
      />
      <div
        className="custom-sparkle"
        style={{
          left: position.x,
          top: position.y,
          opacity: visible ? 1 : 0,
        }}
      >
        ✦
      </div>
    </>
  );
}
