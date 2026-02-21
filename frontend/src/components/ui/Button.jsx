export default function Button({ children, onClick, type="button" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="bg-[var(--primary-500)] hover:bg-[var(--primary-700)] text-white px-4 py-2 rounded-lg"
    >
      {children}
    </button>
  );
}
