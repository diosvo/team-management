import { Heading, type HeadingProps } from '@chakra-ui/react';

type PageTitleProps = Omit<HeadingProps, 'title' | 'children'> & {
  title: string;
};

export default function PageTitle({ title, ...rest }: PageTitleProps) {
  return (
    <Heading as="h2" size="lg" {...rest}>
      {title}
    </Heading>
  );
}
