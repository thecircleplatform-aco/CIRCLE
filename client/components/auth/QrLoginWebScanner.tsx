import React from 'react';

type Props = {
  onScan: (data: string) => void;
  disabled?: boolean;
  accent: string;
  startingLabel: string;
  errorLabel: string;
};

/** Native stub — web implementation lives in QrLoginWebScanner.web.tsx */
export default function QrLoginWebScanner(_props: Props) {
  return null;
}
