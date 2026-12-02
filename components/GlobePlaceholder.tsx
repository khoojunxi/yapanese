// Shown while the 3D globe loads, or instead of it when the device has no WebGL.
export default function GlobePlaceholder() {
  return (
    <div className="flex aspect-square w-full items-center justify-center" aria-hidden="true">
      <div className="aspect-square w-4/5 rounded-full bg-gradient-to-br from-teal-100 via-teal-50 to-amber-50 shadow-[inset_-20px_-30px_60px_rgba(15,118,110,0.18)]" />
    </div>
  );
}
