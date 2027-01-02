/**
 * The search box of an Admin list. The list follows the typing after a
 * short pause; Enter and leaving the field apply it at once.
 */

import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Search } from 'lucide-react';
import { Input } from '@desavii/ui/components/form-controls';

const TYPING_PAUSE_MS = 400;
const ICON_SIZE = 18;

export default function SearchField({
  label,
  placeholder = undefined,
  type = 'text',
  value,
  onSearch,
}) {
  const [text, setText] = useState(value);
  const timer = useRef(null);

  // The applied value also changes from outside: "Clear filters", Back.
  useEffect(() => setText(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(nextText) {
    clearTimeout(timer.current);
    const trimmed = nextText.trim();
    if (trimmed !== value) onSearch(trimmed);
  }

  return (
    <Input
      label={label}
      type={type}
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        const nextText = event.target.value;
        setText(nextText);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => apply(nextText), TYPING_PAUSE_MS);
      }}
      onBlur={() => apply(text)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        // Searching inside a dialog must not send the dialog.
        event.preventDefault();
        apply(text);
      }}
      iconLeft={<Search size={ICON_SIZE} aria-hidden="true" />}
    />
  );
}

SearchField.propTypes = {
  label: PropTypes.string.isRequired,
  placeholder: PropTypes.string,
  // `number` for a record's number.
  type: PropTypes.oneOf(['text', 'number']),
  value: PropTypes.string.isRequired,
  onSearch: PropTypes.func.isRequired,
};
