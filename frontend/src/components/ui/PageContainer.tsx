/** Shared width + padding for page content. */
export function PageContainer({
  children,
  width = "default",
  className = "",
}: {
  children: React.ReactNode;
  width?: "default" | "narrow";
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full px-4 sm:px-6 ${width === "narrow" ? "max-w-xl" : "max-w-6xl"} ${className}`}
    >
      {children}
    </div>
  );
}