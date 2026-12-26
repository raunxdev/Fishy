export default function CoachAvatar({ size = 88 }) {
  return (
    <img
      src="/coach.png"
      alt="Coach"
      draggable={false}
      className="shrink-0 select-none object-contain object-bottom"
      style={{ width: size, height: size }}
    />
  );
}
