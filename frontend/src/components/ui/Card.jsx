export default function Card({ children, className, ...rest }) {
  return (
    <div
      className={`bg-white rounded-xl shadow-sm border border-gray-200/80 p-6 transition-shadow hover:shadow-md ${className || ""}`}
      {...rest}
    >
      {children}
    </div>
  );
}
