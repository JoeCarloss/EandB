import { Button } from '../Button';

// 테스트 환경이 TypeScript, React Native 코드를 변환해 불러올 수 있는지 확인한다.
// 화면의 동작은 에뮬레이터에서 확인한다.
test('React Native 컴포넌트를 불러와 만들 수 있다', () => {
  const onPress = jest.fn();
  const element = Button({ label: '다음', onPress });
  expect(element.props).toMatchObject({ onPress, disabled: false });
});
