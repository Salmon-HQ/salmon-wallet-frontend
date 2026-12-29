/** The network question between the phrase and the password. */
export interface NetworkChoicePageProps {
  flowType: 'create' | 'recover';
  onBack: () => void;
  onContinue: () => void;
}
