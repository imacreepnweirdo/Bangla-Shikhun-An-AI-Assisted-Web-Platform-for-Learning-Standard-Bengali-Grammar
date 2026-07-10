interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
}

const Progress = ({ value, max = 100, className = '' }: ProgressProps) => {
  const percentage = Math.round((value / max) * 100);
  
  return (
    <div className={`h-2 w-full rounded-full bg-gray-200 overflow-hidden ${className}`}>
      <div
        className="h-full bg-bengal-600 transition-all duration-300"
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
};

export { Progress };
