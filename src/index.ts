import React from 'react';
import {registerRoot} from 'remotion';
import {DecemberRoot} from './DecemberVideo';
import {BlueprintRoot} from './BlueprintScaffold';
import {Root as Root2D} from './Example';
import {RootType} from './ExampleType';

registerRoot(() =>
  React.createElement(
    React.Fragment,
    null,
    React.createElement(DecemberRoot),
    React.createElement(BlueprintRoot),
    React.createElement(Root2D),
    React.createElement(RootType),
  ),
);
