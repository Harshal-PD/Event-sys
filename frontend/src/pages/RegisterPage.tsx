import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth.api';
import { extractApiErrorMessage } from '../api/client';
import { AlertBanner } from '../components/AlertBanner';
import { AuthCardLayout } from '../components/AuthCardLayout';
import { useAuth } from '../context/authContextValue';
import { registerFormSchema, type RegisterFormValues } from '../validators/authSchemas';

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20';

export function RegisterPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const registerMutation = useMutation({
    mutationFn: (values: RegisterFormValues) => authApi.register(values),
    onSuccess: (data) => {
      setSession(data);
      navigate('/', { replace: true });
    },
  });

  const onSubmit = (values: RegisterFormValues) => {
    registerMutation.mutate({
      name: values.name,
      email: values.email,
      password: values.password,
    });
  };

  return (
    <AuthCardLayout
      title="Create your account"
      subtitle="Book concerts, conferences, sports, and theatre in seconds."
      footerPrompt="Already have an account?"
      footerLinkLabel="Sign in"
      footerLinkTo="/login"
    >
      {registerMutation.isError && (
        <div className="mb-5">
          <AlertBanner variant="error" message={extractApiErrorMessage(registerMutation.error)} />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-slate-700">
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            placeholder="Alex Morgan"
            {...register('name')}
            className={INPUT_CLASS}
          />
          {errors.name && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.name.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-slate-700">
            Email address
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...register('email')}
            className={INPUT_CLASS}
          />
          {errors.email && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            {...register('password')}
            className={INPUT_CLASS}
          />
          {errors.password && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={registerMutation.isPending}
          className="mt-2 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {registerMutation.isPending ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
    </AuthCardLayout>
  );
}
