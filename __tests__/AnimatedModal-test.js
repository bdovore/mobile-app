/* Volet affiché par-dessus l'écran (remplace react-native-modal) */

import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {BackHandler, Modal, Text} from 'react-native';

import {
  AnimatedModal,
  DragArea,
  SwipeThreshold,
} from '../components/AnimatedModal';

const mockPan = {};
jest.mock('react-native/Libraries/Interaction/PanResponder', () => ({
  __esModule: true,
  default: {
    create: handlers => {
      Object.assign(mockPan, handlers);
      return {panHandlers: {onDragTest: true}};
    },
  },
}));

let tree;
const render = ({children = <Text>Contenu</Text>, ...props}) => {
  const element = <AnimatedModal {...props}>{children}</AnimatedModal>;
  act(() => {
    tree ? tree.update(element) : (tree = renderer.create(element));
  });
  // Sur Android, la fenêtre s'ouvre à l'image suivante
  act(() => jest.advanceTimersByTime(20));
};
const contents = () => tree.root.findAllByType(Text).length;
const settle = () => act(() => jest.runAllTimers());

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => tree.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("n'affiche rien tant qu'il est fermé", () => {
  const onHidden = jest.fn();
  render({isVisible: false, onHidden});
  expect(contents()).toBe(0);
  expect(onHidden).not.toHaveBeenCalled();
});

it("prévient une fois retiré, à la fin de l'animation de fermeture", () => {
  const onHidden = jest.fn();
  render({isVisible: true, onHidden});
  settle();
  expect(contents()).toBe(1);
  render({isVisible: false, onHidden});
  settle();
  expect(contents()).toBe(0);
  expect(onHidden).toHaveBeenCalledTimes(1);
  // Et peut être ouvert à nouveau
  render({isVisible: true, onHidden});
  expect(contents()).toBe(1);
});

it('se ferme au toucher du fond et par le bouton retour', () => {
  const onClose = jest.fn();
  render({isVisible: true, onClose});
  act(() => tree.root.findByProps({testID: 'modal-backdrop'}).props.onPress());
  expect(onClose).toHaveBeenCalledTimes(1);
  act(() => tree.root.findByType(Modal).props.onRequestClose());
  expect(onClose).toHaveBeenCalledTimes(2);
});

it("dans son parent, n'écoute le bouton retour que lorsqu'il est ouvert", () => {
  const onClose = jest.fn();
  const remove = jest.fn();
  const listen = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockReturnValue({remove});
  render({isVisible: false, coverScreen: false, onClose});
  expect(listen).not.toHaveBeenCalled();
  render({isVisible: true, coverScreen: false, onClose});
  expect(tree.root.findAllByType(Modal).length).toBe(0);
  expect(listen.mock.calls[0][1]()).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(1);
  render({isVisible: false, coverScreen: false, onClose});
  expect(remove).toHaveBeenCalled();
});

describe('glissement', () => {
  const drop = gesture => act(() => mockPan.onPanResponderRelease({}, gesture));

  it('se ferme au-delà du seuil, dans une direction permise', () => {
    const onClose = jest.fn();
    render({isVisible: true, onClose, swipeDirections: ['down']});
    drop({dx: 0, dy: SwipeThreshold - 1});
    drop({dx: 0, dy: -SwipeThreshold * 2});
    drop({dx: SwipeThreshold * 2, dy: 0});
    expect(onClose).not.toHaveBeenCalled();
    drop({dx: 0, dy: SwipeThreshold + 1});
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('se ferme vers la droite si elle est permise', () => {
    const onClose = jest.fn();
    render({isVisible: true, onClose, swipeDirections: ['down', 'right']});
    drop({dx: SwipeThreshold + 1, dy: 0});
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  const dragged = node => node.props.onDragTest === true;

  it('se fait glisser depuis tout son contenu', () => {
    render({isVisible: true});
    expect(mockPan.onMoveShouldSetPanResponder({}, {dx: 0, dy: 20})).toBe(true);
    expect(mockPan.onMoveShouldSetPanResponder({}, {dx: 0, dy: 1})).toBe(false);
    expect(dragged(tree.root.findByProps({testID: 'modal-content'}))).toBe(
      true,
    );
  });

  // Sinon le doigt posé sur la liste des avis fermait la feuille, ou ne la
  // faisait pas défiler
  it('défilable, ne se fait glisser que par son bandeau', () => {
    render({
      isVisible: true,
      scrollable: true,
      children: (
        <>
          <DragArea testID="header">
            <Text>Titre</Text>
          </DragArea>
          <Text>Contenu</Text>
        </>
      ),
    });
    expect(dragged(tree.root.findByProps({testID: 'modal-content'}))).toBe(
      false,
    );
    const header = tree.root
      .findAllByProps({testID: 'header'})
      .find(node => node.type === 'View');
    expect(dragged(header)).toBe(true);
  });
});
