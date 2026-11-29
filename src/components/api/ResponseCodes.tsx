import React, {type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import STATUS_TEXTS from './statusTexts';

/** Where the codes every request can get (`common`) are explained. */
const COMMON_CODES_DOC = '/preliminary/general-information#status-codes';

export type ResponseCodeProps = {
  /** HTTP status code, e.g. "200". */
  code: string | number;
  /** Short meaning; defaults to the standard text for the code. */
  title?: string;
  /**
   * A code that the request dispatcher can return for any request (411, 412, 413, 414, 501, 503):
   * listed in one line under the tabs instead of getting a tab of its own.
   */
  common?: boolean;
  /** Example response body (usually a ```json block) and/or the causes of the code. */
  children?: ReactNode;
};

/** Data-only element: rendered by the surrounding <ResponseCodes>. */
export function ResponseCode(_props: ResponseCodeProps): ReactNode {
  return null;
}

/**
 * GitBook-style "Response status code" tabs, one tab per <ResponseCode>; the `common` codes are
 * listed in one line below the tabs, linking to General information.
 */
export function ResponseCodes({children}: {children?: ReactNode}): ReactNode {
  const items = React.Children.toArray(children).filter(
    (child): child is React.ReactElement<ResponseCodeProps> =>
      React.isValidElement(child) && typeof (child.props as ResponseCodeProps).code !== 'undefined',
  );
  if (items.length === 0) {
    return null;
  }
  const tabs = items.filter((item) => !item.props.common);
  const common = items.filter((item) => item.props.common);
  const titleOf = (item: React.ReactElement<ResponseCodeProps>) => {
    const code = String(item.props.code);
    return item.props.title ?? STATUS_TEXTS[code] ?? '';
  };
  return (
    <div className="api-response-codes">
      {tabs.length > 0 && (
        <Tabs>
          {tabs.map((item, index) => {
            const code = String(item.props.code);
            const title = titleOf(item);
            return (
              <TabItem key={`${code}-${index}`} value={`${code}-${index}`} label={title ? `${code}: ${title}` : code}>
                {item.props.children ?? <p className="api-response-codes__empty">No response body.</p>}
              </TabItem>
            );
          })}
        </Tabs>
      )}
      {common.length > 0 && (
        <p className="api-response-codes__common">
          Also possible for any request (empty body):{' '}
          {common.map((item, index) => (
            <React.Fragment key={String(item.props.code)}>
              {index > 0 && ', '}
              <span title={titleOf(item)}>
                <code>{String(item.props.code)}</code> {titleOf(item).replace(/^Protocol error - /, '')}
              </span>
            </React.Fragment>
          ))}
          . See <Link to={COMMON_CODES_DOC}>Status codes</Link>.
        </p>
      )}
    </div>
  );
}

export default ResponseCodes;
