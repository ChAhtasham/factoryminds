'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { upsertWorker } from '@/app/actions/workers';
import { toast } from '@/hooks/use-toast';

const formSchema = z.object({
  full_name: z.string().min(2, 'Name is required'),
  employee_id: z.string().min(1, 'Employee ID is required'),
  department_id: z.string().optional(),
  designation: z.string().optional(),
  date_joined: z.string(),
  employment_type: z.enum(['permanent', 'contract', 'daily']),
});

type WorkerFormValues = z.infer<typeof formSchema>;

export function WorkerForm({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const [loading, setLoading] = useState(false);

  const defaultValues: WorkerFormValues = {
    full_name: '',
    employee_id: '',
    department_id: '',
    designation: '',
    date_joined: new Date().toISOString().split('T')[0],
    employment_type: 'permanent',
  };

  const form = useForm<WorkerFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues,
  });

  async function onSubmit(values: WorkerFormValues) {
    try {
      setLoading(true);

      const formData = new FormData();

      Object.entries(values).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          formData.append(key, String(value));
        }
      });

      formData.append('tenant_id', tenantId);
      formData.append('tenantSlug', tenantSlug);

      const result = await upsertWorker(formData);

      if (result.success) {
        toast({
          title: 'Worker added',
          description: 'The workforce database has been updated.',
        });

        form.reset(defaultValues);
      } else {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: result.error ?? 'Something went wrong.',
        });
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to register worker.',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
        <FormField
          control={form.control}
          name="full_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Name</FormLabel>
              <FormControl>
                <Input placeholder="John Doe" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="employee_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Employee ID</FormLabel>
                <FormControl>
                  <Input placeholder="EMP-001" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="employment_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Type</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="permanent">Permanent</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                    <SelectItem value="daily">Daily Wage</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Adding...' : 'Register Worker'}
        </Button>
      </form>
    </Form>
  );
}
