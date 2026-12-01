#!/usr/bin/perl
# Runs the plugin's PURE modules for lib/plugin-parity.test.js: reads [{ module, fn, args }] as JSON on stdin, answers
# [result…] as JSON — so the server's JavaScript and the plugin's Perl are run over ONE table and must agree.
use strict;
use warnings;
use FindBin;
use JSON::PP;
my $json = JSON::PP->new->utf8->canonical->allow_nonref;
my $calls = $json->decode(do { local $/; <STDIN> });
# The answers are PRINTED as Lyrion prints them, with JSON::XS where it is installed: unlike JSON::PP it quotes a number
# that was ever used as text (an `eq`, a hash key, an interpolation), the trap only a real Lyrion used to show.
my $out = eval { require JSON::XS; JSON::XS->new->utf8->canonical->allow_nonref } || $json;
# Digest::SHA1 is Lyrion's own (bootstrap.pm): where this Perl lacks it, the same digest from the core's Digest::SHA
unless (eval { require Digest::SHA1; 1 }) { require Digest::SHA; $INC{'Digest/SHA1.pm'} = 1; no warnings 'once'; *Digest::SHA1::sha1_hex = \&Digest::SHA::sha1_hex; *Digest::SHA1::sha1 = \&Digest::SHA::sha1 }
# the plugin's own modules by their package names, as Lyrion finds them in the plugin's folder
unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
my %loaded;
my @out;
for my $c (@$calls) {
	require "Plugins/MallardHelper/$c->{module}.pm" unless $loaded{$c->{module}}++;
	no strict 'refs';
	my $fn = \&{"Plugins::MallardHelper::$c->{module}::$c->{fn}"};
	push @out, $fn->(@{ $c->{args} || [] });
}
print $out->encode(\@out);
