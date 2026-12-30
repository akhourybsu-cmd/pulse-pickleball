import { useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function PasswordInput({ className, ...props }: ComponentProps<'input'>) {
  const [visible, setVisible] = useState(false);
  const label = props.id === 'confirmPassword' ? 'confirmation password' : 'password';
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible && !props.disabled ? 'text' : 'password'}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={cn('h-11 pr-11', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((shown) => !shown)}
        disabled={props.disabled}
        aria-label={`${visible ? 'Hide' : 'Show'} ${label}`}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
      </button>
    </div>
  );
}
