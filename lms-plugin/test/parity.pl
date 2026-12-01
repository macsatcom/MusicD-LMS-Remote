#!/usr/bin/perl
# Runs the plugin's PURE modules for lib/plugin-parity.test.js: reads [{ module, fn, args }] as JSON on stdin, answers
# [result…] as JSON — so the server's JavaScript and the plugin's Perl are run over ONE table and must agree.
use strict;
use warnings;
use FindBin;
use JSON::PP;
my $json = JSON::PP->new->utf8->canonical->allow_nonref;
my $calls = $json->decode(do { local $/; <STDIN> });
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
print $json->encode(\@out);
