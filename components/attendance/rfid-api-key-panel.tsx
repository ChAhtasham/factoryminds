'use client';

import { useState, useTransition } from 'react';
import { Copy, KeyRound, Loader2, RefreshCw } from 'lucide-react';

import { issueRfidApiKey } from '@/app/actions/attendance';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface RfidApiKeyPanelProps {
  tenantSlug: string;
  currentKey?: string | null;
}

export function RfidApiKeyPanel({
  tenantSlug,
  currentKey,
}: RfidApiKeyPanelProps) {
  const [apiKey, setApiKey] = useState(currentKey ?? '');
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleGenerate = () => {
    startTransition(async () => {
      const result = await issueRfidApiKey({ tenantSlug });

      if (!result.success) {
        toast({
          title: 'Unable to generate key',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      setApiKey(result.apiKey);
      toast({
        title: apiKey ? 'Key rotated' : 'Key generated',
        description: 'Use this bearer token on your RFID reader or terminal.',
      });
    });
  };

  const handleCopy = async () => {
    if (!apiKey) {
      return;
    }

    await navigator.clipboard.writeText(apiKey);
    toast({
      title: 'Copied',
      description: 'RFID API key copied to the clipboard.',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input readOnly value={apiKey || 'No RFID API key generated yet'} />
        <Button
          disabled={!apiKey}
          onClick={handleCopy}
          type="button"
          variant="outline"
        >
          <Copy className="mr-2 h-4 w-4" />
          Copy
        </Button>
      </div>

      <Button disabled={isPending} onClick={handleGenerate} type="button">
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : apiKey ? (
          <RefreshCw className="mr-2 h-4 w-4" />
        ) : (
          <KeyRound className="mr-2 h-4 w-4" />
        )}
        {apiKey ? 'Regenerate RFID key' : 'Generate RFID key'}
      </Button>
    </div>
  );
}
