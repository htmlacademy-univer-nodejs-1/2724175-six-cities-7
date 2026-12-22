import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MIN_COMMENT_LENGTH, SubmitStatus } from '../../const';
import ReviewForm from './review-form';

test('нулевую оценку нужно выбрать явно; после отправки выбор сбрасывается', async () => {
  const user = userEvent.setup();
  const onSubmit = jest.fn();
  const { rerender } = render(<ReviewForm onSubmit={onSubmit} submitStatus={SubmitStatus.Still} />);
  const text = 'а'.repeat(MIN_COMMENT_LENGTH);
  const submit = screen.getByRole('button', { name: 'Submit' });
  const zero = screen.getByRole('radio', { name: '0 stars' });

  await user.type(screen.getByRole('textbox'), text);
  expect(zero).not.toBeChecked();
  expect(submit).toBeDisabled();

  await user.click(zero);
  expect(submit).toBeEnabled();
  await user.click(submit);
  expect(onSubmit).toHaveBeenCalledWith({ comment: text, rating: 0 });

  rerender(<ReviewForm onSubmit={onSubmit} submitStatus={SubmitStatus.Fullfilled} />);
  expect(zero).not.toBeChecked();
  expect(submit).toBeDisabled();
});
