import HomeScreen from '../../app/index';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

// 테스트 환경이 TypeScript, React Native 코드를 변환해 불러올 수 있는지 확인한다.
// 화면 내용은 M4에서 검증한다.
test('홈 화면을 불러와 만들 수 있다', () => {
  expect(HomeScreen()).toBeTruthy();
});
